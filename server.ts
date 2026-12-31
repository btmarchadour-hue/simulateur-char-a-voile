import crypto from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  SESSION_COOKIE_NAME,
  SPOTIFY_AUTHORIZE_URL,
  SPOTIFY_SCOPES,
  SPOTIFY_TOKEN_URL,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSpotifySession,
  getRedirectUri,
  getValidSpotifyAccessToken,
  isAllowedRequestOrigin,
  isSpotifyOAuthConfigured,
  renderOAuthCallbackHtml,
  saveSpotifySession,
} from './server/spotifyOAuth.ts';
import {
  createCryptographicId,
  createSecretToken,
  safeTokenEqual,
  SlidingWindowRateLimiter,
  validateRaceFinishTime,
} from './server/securityUtils.ts';
import { createStageWebSocketServer } from './server/stageServer.ts';
import { getCachedFrenchSpotsWeather } from './server/weatherCache.ts';
import type {
  ClientToServerMessage,
  MultiplayerProfile,
  MultiplayerRoomSettings,
  PublicRoomSummary,
  RaceChatMessage,
  RacePlayerState,
  RaceRoomEvent,
  RaceRoomEventKind,
  RaceRoomPhase,
  RaceRoomSnapshot,
  ServerToClientMessage,
} from './src/sim/multiplayerTypes.ts';
import {
  computeGridStartPose,
  generateRoomCode,
  getMultiplayerGridOrigin,
  sanitizeChatText,
  sanitizePilotName,
  sanitizeRoomCode,
  sortRaceStandings,
} from './src/sim/multiplayerTypes.ts';

interface ServerPlayer extends RacePlayerState {
  ws: WebSocket | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  reconnectToken: string;
}

interface ServerRoom {
  code: string;
  phase: RaceRoomPhase;
  hostId: string;
  heatNumber: number;
  heatScored: boolean;
  settings: MultiplayerRoomSettings;
  waitEndsAtMs: number | null;
  waitTimer: ReturnType<typeof setTimeout> | null;
  countdownEndsAtMs: number | null;
  raceStartedAtMs: number | null;
  countdownTimer: ReturnType<typeof setTimeout> | null;
  lastEvent: RaceRoomEvent | null;
  eventSeq: number;
  chatMessages: RaceChatMessage[];
  chatSeq: number;
  players: Map<string, ServerPlayer>;
}

const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS_PER_ROOM = 12;
const MAX_ROOMS = 60;
const MAX_TOTAL_WS_CLIENTS = 400;
const WS_MAX_PAYLOAD_BYTES = 64 * 1024;
/** Keep disconnected mobile players & rooms alive for 3 minutes (e.g. switching to WhatsApp to share code) */
const RECONNECT_GRACE_MS = 180_000;
const MIN_JOIN_BUFFER_MS = 25_000;
const rooms = new Map<string, ServerRoom>();

const ALLOWED_SPOT_IDS = new Set([
  'lestrevet',
  'st_brevin',
  'berck',
  'st_jean_monts',
  'quiberon',
  'omaha',
  'le_touquet',
]);
const ALLOWED_SAND_TYPES = new Set(['lisse', 'mouille', 'mou', 'coquillages']);
const ALLOWED_SAIL_SIZES = new Set(['3.0', '4.5', '5.5', '6.0']);

function sanitizeHexColor(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : fallback;
}

function sanitizeSailNumber(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const clean = raw.replace(/[^a-zA-Z0-9 -]/g, '').trim().slice(0, 6);
  return clean || fallback;
}

function sanitizeSailSizeId(
  raw: unknown,
  fallback: MultiplayerProfile['sailSizeId'],
): MultiplayerProfile['sailSizeId'] {
  return typeof raw === 'string' && ALLOWED_SAIL_SIZES.has(raw)
    ? (raw as MultiplayerProfile['sailSizeId'])
    : fallback;
}

function sanitizeSpotId(
  raw: unknown,
  fallback: MultiplayerRoomSettings['spotId'],
): MultiplayerRoomSettings['spotId'] {
  return typeof raw === 'string' && ALLOWED_SPOT_IDS.has(raw)
    ? (raw as MultiplayerRoomSettings['spotId'])
    : fallback;
}

function sanitizeSandType(
  raw: unknown,
  fallback: MultiplayerRoomSettings['sandType'],
): MultiplayerRoomSettings['sandType'] {
  return typeof raw === 'string' && ALLOWED_SAND_TYPES.has(raw)
    ? (raw as MultiplayerRoomSettings['sandType'])
    : fallback;
}

function sanitizeProfile(
  raw: unknown,
  fallback?: Partial<MultiplayerProfile>,
): MultiplayerProfile {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    name: sanitizePilotName(typeof obj.name === 'string' ? obj.name : fallback?.name ?? ''),
    hullColor: sanitizeHexColor(obj.hullColor, fallback?.hullColor ?? '#1162c7'),
    sailPrimaryColor: sanitizeHexColor(
      obj.sailPrimaryColor,
      fallback?.sailPrimaryColor ?? '#1162c7',
    ),
    sailAccentColor: sanitizeHexColor(obj.sailAccentColor, fallback?.sailAccentColor ?? '#f8fafc'),
    sailNumber: sanitizeSailNumber(obj.sailNumber, fallback?.sailNumber ?? '29'),
    sailSizeId: sanitizeSailSizeId(obj.sailSizeId, fallback?.sailSizeId ?? '4.5'),
  };
}

function createPlayerId(): string {
  return createCryptographicId('p', 8);
}

function sendRawSafe(ws: WebSocket | null, payload: string): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(payload);
  } catch {
    // Ignore transient broken-pipe / half-open mobile socket errors so other players still receive broadcasts
  }
}

function sendJson(ws: WebSocket | null, msg: ServerToClientMessage): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    sendRawSafe(ws, JSON.stringify(msg));
  }
}

function setRoomEvent(room: ServerRoom, kind: RaceRoomEventKind, actorName?: string): void {
  room.eventSeq += 1;
  room.lastEvent = {
    id: room.eventSeq,
    kind,
    actorName,
    playerCount: room.players.size,
    atMs: Date.now(),
  };
}

function buildSnapshot(room: ServerRoom): RaceRoomSnapshot {
  const players: RacePlayerState[] = [];
  for (const p of room.players.values()) {
    const { ws: _ws, disconnectTimer: _dt, reconnectToken: _rt, ...publicState } = p;
    players.push(publicState);
  }
  players.sort((a, b) => a.gridSlot - b.gridSlot);
  return {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    heatNumber: room.heatNumber,
    settings: { ...room.settings },
    waitEndsAtMs: room.waitEndsAtMs,
    countdownEndsAtMs: room.countdownEndsAtMs,
    raceStartedAtMs: room.raceStartedAtMs,
    lastEvent: room.lastEvent ? { ...room.lastEvent } : null,
    chatMessages: room.chatMessages.slice(-20),
    players,
    serverTimeMs: Date.now(),
  };
}

function broadcastSnapshot(room: ServerRoom, excludePlayerId?: string): void {
  const payload = JSON.stringify({
    type: 'room:snapshot',
    snapshot: buildSnapshot(room),
  } satisfies ServerToClientMessage);
  for (const p of room.players.values()) {
    if (excludePlayerId && p.id === excludePlayerId) continue;
    sendRawSafe(p.ws, payload);
  }
}

function broadcastChatMessage(room: ServerRoom, message: RaceChatMessage): void {
  const payload = JSON.stringify({
    type: 'room:chat',
    message,
  } satisfies ServerToClientMessage);
  for (const p of room.players.values()) {
    sendRawSafe(p.ws, payload);
  }
}

/** Award FISLY low-point series scores once per completed heat (1st = 1pt, 2nd = 2pts...) */
function scoreCompletedHeat(room: ServerRoom): void {
  if (room.heatScored) return;
  const allPlayers = Array.from(room.players.values());
  const anyFinished = allPlayers.some((p) => p.finished);
  if (!anyFinished) return;

  const ranked = sortRaceStandings(allPlayers);
  ranked.forEach((rankedPlayer, idx) => {
    const target = room.players.get(rankedPlayer.id);
    if (!target) return;
    if (target.finished || target.connected) {
      const rank = idx + 1;
      target.seriesPoints += rank;
      target.racesCompleted += 1;
      target.lastHeatRank = rank;
      if (rank === 1 && target.finished) {
        target.wins += 1;
      }
    }
  });
  room.heatScored = true;
}

function assignGridSlots(room: ServerRoom): void {
  let slot = 0;
  for (const p of room.players.values()) {
    p.gridSlot = slot++;
  }
}

function clearRoomWaitTimer(room: ServerRoom): void {
  if (room.waitTimer) {
    clearTimeout(room.waitTimer);
    room.waitTimer = null;
  }
  room.waitEndsAtMs = null;
}

function startRoomCountdown(room: ServerRoom, countdownSec = 5, manualByHostName?: string): void {
  clearRoomWaitTimer(room);
  if (room.countdownTimer) {
    clearTimeout(room.countdownTimer);
    room.countdownTimer = null;
  }

  const wasFinished = room.phase === 'finished';
  if (wasFinished) {
    scoreCompletedHeat(room);
    room.heatNumber += 1;
  }
  room.heatScored = false;

  const sec = Math.max(3, Math.min(8, Math.round(countdownSec)));
  const now = Date.now();
  room.phase = 'countdown';
  room.countdownEndsAtMs = now + sec * 1000;
  room.raceStartedAtMs = null;

  const gridOrigin = getMultiplayerGridOrigin(room.settings.courseMode);
  for (const p of room.players.values()) {
    const pose = computeGridStartPose(
      gridOrigin.startX,
      gridOrigin.startZ,
      gridOrigin.nextX,
      gridOrigin.nextZ,
      p.gridSlot,
    );
    p.x = pose.x;
    p.z = pose.z;
    p.vx = 0;
    p.vz = 0;
    p.headingRad = pose.headingRad;
    p.speedKmh = 0;
    p.ready = false;
    p.finished = false;
    p.finishTimeSec = null;
    p.currentLap = 1;
    p.nextMarkIndex = 1;
    p.progressScore = 0;
  }

  if (wasFinished) {
    setRoomEvent(room, 'next_heat', manualByHostName);
  } else if (manualByHostName) {
    setRoomEvent(room, 'manual_start', manualByHostName);
  }
  broadcastSnapshot(room);

  room.countdownTimer = setTimeout(() => {
    room.countdownTimer = null;
    if (!rooms.has(room.code)) return;
    room.phase = 'running';
    room.raceStartedAtMs = Date.now();
    broadcastSnapshot(room);
  }, sec * 1000);
}

function scheduleRoomWaitTimer(room: ServerRoom, waitSec: number | null): void {
  if (room.waitTimer) {
    clearTimeout(room.waitTimer);
    room.waitTimer = null;
  }
  if (!waitSec || waitSec <= 0 || room.phase !== 'lobby') {
    room.waitEndsAtMs = null;
    return;
  }
  const clampedSec = Math.max(5, Math.min(300, Math.round(waitSec)));
  const durationMs = clampedSec * 1000;
  room.waitEndsAtMs = Date.now() + durationMs;

  room.waitTimer = setTimeout(() => {
    room.waitTimer = null;
    if (!rooms.has(room.code) || room.phase !== 'lobby') return;
    room.waitEndsAtMs = null;
    const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
    if (connectedCount >= 2) {
      startRoomCountdown(room, 5);
    } else {
      setRoomEvent(room, 'waiting_more');
      broadcastSnapshot(room);
    }
  }, durationMs);
}

function makeDefaultPlayer(
  id: string,
  ws: WebSocket,
  profile: MultiplayerProfile,
  isHost: boolean,
  gridSlot: number,
  courseMode: MultiplayerRoomSettings['courseMode'],
): ServerPlayer {
  const origin = getMultiplayerGridOrigin(courseMode);
  const pose = computeGridStartPose(
    origin.startX,
    origin.startZ,
    origin.nextX,
    origin.nextZ,
    gridSlot,
  );
  const safeProfile = sanitizeProfile(profile);
  return {
    id,
    ws,
    disconnectTimer: null,
    reconnectToken: createSecretToken(16),
    connected: true,
    ready: false,
    name: safeProfile.name,
    hullColor: safeProfile.hullColor,
    sailPrimaryColor: safeProfile.sailPrimaryColor,
    sailAccentColor: safeProfile.sailAccentColor,
    sailNumber: safeProfile.sailNumber,
    sailSizeId: safeProfile.sailSizeId,
    isHost,
    gridSlot,
    x: pose.x,
    z: pose.z,
    vx: 0,
    vz: 0,
    headingRad: pose.headingRad,
    heelRad: 0,
    boomAngleRad: 0,
    steerRad: 0,
    speedKmh: 0,
    sheetTrim: 0.2,
    luffing: true,
    currentLap: 1,
    nextMarkIndex: 1,
    progressScore: 0,
    finished: false,
    finishTimeSec: null,
    seriesPoints: 0,
    racesCompleted: 0,
    wins: 0,
    lastHeatRank: null,
    lastUpdatedMs: Date.now(),
  };
}

function removePlayerFromRoom(room: ServerRoom, playerId: string): void {
  const existing = room.players.get(playerId);
  if (!existing) return;
  if (existing.disconnectTimer) {
    clearTimeout(existing.disconnectTimer);
    existing.disconnectTimer = null;
  }
  const departingName = existing.name;
  room.players.delete(playerId);

  if (room.players.size === 0) {
    clearRoomWaitTimer(room);
    if (room.countdownTimer) clearTimeout(room.countdownTimer);
    rooms.delete(room.code);
    return;
  }

  if (room.hostId === playerId) {
    const nextHost =
      Array.from(room.players.values()).find((p) => p.connected) ??
      room.players.values().next().value;
    if (nextHost) {
      room.hostId = nextHost.id;
      nextHost.isHost = true;
    }
  }
  assignGridSlots(room);
  setRoomEvent(room, 'left', departingName);
  broadcastSnapshot(room);
}

function markPlayerTemporarilyDisconnected(room: ServerRoom, playerId: string): void {
  const player = room.players.get(playerId);
  if (!player) return;
  player.ws = null;
  player.connected = false;

  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
  }
  player.disconnectTimer = setTimeout(() => {
    player.disconnectTimer = null;
    if (!rooms.has(room.code)) return;
    if (!player.connected) {
      removePlayerFromRoom(room, playerId);
    }
  }, RECONNECT_GRACE_MS);

  broadcastSnapshot(room);
}

async function startServer(): Promise<void> {
  const app = express();
  // Trust Nginx TLS proxy so Secure; SameSite=None cookies work inside the AI Studio iframe
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());

  const server = http.createServer(app);

  const BASE_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    partitioned: true,
    path: '/',
  };

  const STATE_COOKIE_BASE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    partitioned: true,
    path: '/auth/callback',
  };

  // Health endpoint for diagnostics & transport detection
  app.get('/api/race-health', (_req, res) => {
    let totalPlayers = 0;
    for (const r of rooms.values()) totalPlayers += r.players.size;
    res.json({ ok: true, activeRooms: rooms.size, totalPlayers });
  });

  // Batched + cached live coastal wind endpoint (cuts browser Open-Meteo calls by >95%)
  app.get('/api/weather', async (_req, res) => {
    try {
      const payload = await getCachedFrenchSpotsWeather();
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Météo temporairement indisponible.' });
    }
  });

  // Live directory of public multiplayer race rooms (1-tap join like WindGP)
  app.get('/api/race-rooms', (_req, res) => {
    const publicRooms: PublicRoomSummary[] = [];
    for (const r of rooms.values()) {
      if (r.settings.isPublic === false) continue;
      const connectedPlayers = Array.from(r.players.values()).filter((p) => p.connected);
      if (connectedPlayers.length === 0) continue;
      const host = r.players.get(r.hostId) ?? connectedPlayers[0];
      publicRooms.push({
        code: r.code,
        hostName: host?.name ?? 'Organisateur',
        spotId: r.settings.spotId,
        courseMode: r.settings.courseMode,
        laps: r.settings.laps,
        windKts: Math.round(r.settings.windKts),
        phase: r.phase,
        heatNumber: r.heatNumber,
        playerCount: r.players.size,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        readyCount: connectedPlayers.filter((p) => p.ready).length,
      });
    }
    publicRooms.sort((a, b) => {
      if (a.phase === 'lobby' && b.phase !== 'lobby') return -1;
      if (b.phase === 'lobby' && a.phase !== 'lobby') return 1;
      return b.playerCount - a.playerCount;
    });
    res.json({ rooms: publicRooms });
  });

  // ---------------------------------------------------------------------------
  // Spotify OAuth 2.0 (Popup flow using APP_URL redirect_uri & HttpOnly session)
  // ---------------------------------------------------------------------------
  app.get('/api/auth/spotify/url', (_req, res) => {
    const clientId = process.env['SPOTIFY_CLIENT_ID']?.trim();
    if (!clientId || !process.env['SPOTIFY_CLIENT_SECRET']?.trim()) {
      res.status(500).json({
        configured: false,
        error:
          'Configurez SPOTIFY_CLIENT_ID et SPOTIFY_CLIENT_SECRET dans AI Studio (Settings > Secrets).',
      });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: SPOTIFY_SCOPES,
      state,
      show_dialog: 'true',
    });
    res.json({ url: `${SPOTIFY_AUTHORIZE_URL}?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            error || 'État OAuth expiré ou invalide. Réessayez la connexion.',
          ),
        );
      return;
    }

    const clientId = process.env['SPOTIFY_CLIENT_ID']?.trim();
    const clientSecret = process.env['SPOTIFY_CLIENT_SECRET']?.trim();
    if (!clientId || !clientSecret) {
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Identifiants Spotify manquants sur le serveur.'));
      return;
    }

    try {
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
      const tokenResp = await fetch(SPOTIFY_TOKEN_URL, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        error?: string;
        error_description?: string;
      };

      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
      }

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveSpotifySession(
        sessionId,
        tokenData.access_token,
        tokenData.refresh_token || null,
        tokenData.expires_in ?? 3600,
      );
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('Spotify OAuth callback error:', err);
      // Avoid 502/503/504 so AI Studio's Nginx proxy does not intercept with warmup.html
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Échec de la connexion Spotify. Réessayez.'));
    }
  });

  app.get('/api/auth/spotify/status', async (req, res) => {
    const configured = isSpotifyOAuthConfigured();
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const accessToken = await getValidSpotifyAccessToken(sid);
    if (!accessToken) {
      res.json({ configured, connected: false, profile: null });
      return;
    }

    try {
      const meResp = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      if (!meResp.ok) {
        if (meResp.status === 401) {
          deleteSpotifySession(sid);
          res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
        }
        res.json({ configured, connected: false, profile: null });
        return;
      }
      const me = (await meResp.json()) as {
        id?: string;
        display_name?: string;
        product?: string;
        images?: Array<{ url?: string }>;
      };
      res.json({
        configured,
        connected: true,
        profile: {
          id: me.id || '',
          displayName: me.display_name || 'Compte Spotify',
          product: me.product || 'free',
          avatarUrl: me.images?.[0]?.url || null,
        },
      });
    } catch {
      res.json({ configured, connected: true, profile: null });
    }
  });

  app.get('/api/spotify/playlists', async (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const accessToken = await getValidSpotifyAccessToken(sid);
    if (!accessToken) {
      res.status(401).json({ error: 'Non connecté à Spotify' });
      return;
    }

    try {
      const plResp = await fetch('https://api.spotify.com/v1/me/playlists?limit=24', {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      });
      if (!plResp.ok) {
        res.status(plResp.status === 401 ? 401 : 400).json({
          error: 'Impossible de charger vos playlists Spotify.',
        });
        return;
      }
      const data = (await plResp.json()) as {
        items?: Array<{
          id?: string;
          name?: string;
          tracks?: { total?: number };
          images?: Array<{ url?: string }>;
          owner?: { display_name?: string };
        } | null>;
      };
      const playlists = (data.items || [])
        .filter(
          (item): item is NonNullable<typeof item> =>
            Boolean(item && item.id && /^[A-Za-z0-9]{10,32}$/.test(item.id) && item.name),
        )
        .map((item) => {
          const rawImg = item.images?.[0]?.url || null;
          const safeImg = rawImg && rawImg.startsWith('https://') ? rawImg : null;
          return {
            id: item.id as string,
            name: item.name as string,
            trackCount: item.tracks?.total ?? 0,
            imageUrl: safeImg,
            ownerName: item.owner?.display_name || '',
          };
        });
      res.json({ playlists });
    } catch {
      res.status(500).json({ error: 'Erreur réseau lors du chargement des playlists.' });
    }
  });

  app.post('/api/auth/spotify/logout', (req, res) => {
    const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
    if (!isAllowedRequestOrigin(req.headers.origin, hostHeader, req.headers['x-forwarded-proto'])) {
      res.status(403).json({ error: 'Origine non autorisée' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteSpotifySession(sid);
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.json({ ok: true });
  });

  // Authoritative WebSocket Servers: Multiplayer Racing (/ws/race) + School Stage Classroom (/ws/stage)
  const wss = new WebSocketServer({ noServer: true, maxPayload: WS_MAX_PAYLOAD_BYTES });
  const stageWss = createStageWebSocketServer(server);

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    const isRaceWs = reqUrl.startsWith('/ws/race');
    const isStageWs = reqUrl.startsWith('/ws/stage');
    if (!isRaceWs && !isStageWs) return;

    const origin = request.headers.origin;
    const hostHeader = request.headers['x-forwarded-host'] || request.headers.host;
    if (
      origin &&
      !isAllowedRequestOrigin(origin, hostHeader, request.headers['x-forwarded-proto'])
    ) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    if (wss.clients.size + stageWss.clients.size >= MAX_TOTAL_WS_CLIENTS) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    if (isRaceWs) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (isStageWs) {
      stageWss.handleUpgrade(request, socket, head, (ws) => {
        stageWss.emit('connection', ws, request);
      });
    }
  });

  // Periodic WebSocket protocol ping to keep mobile & reverse-proxy connections alive
  const wsPingInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.ping();
        } catch {
          // ignore
        }
      }
    }
  }, 25_000);
  server.on('close', () => clearInterval(wsPingInterval));

  wss.on('connection', (ws) => {
    let playerId = createPlayerId();
    let currentRoom: ServerRoom | null = null;
    const rateLimiter = new SlidingWindowRateLimiter();

    // Prevent unhandled mobile TCP reset errors from crashing the server & wiping active rooms
    ws.on('error', () => {
      // Handled cleanly by the close event
    });

    ws.on('message', (raw) => {
      try {
      let msg: ClientToServerMessage;
      try {
        const parsed: unknown = JSON.parse(String(raw));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as ClientToServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        sendJson(ws, {
          type: 'pong',
          serverTimeMs: Date.now(),
          clientSentMs: msg.clientSentMs,
        });
        return;
      }

      if (msg.type === 'room:create') {
        if (!rateLimiter.allow('room_ctrl', 10, 30_000)) {
          sendJson(ws, {
            type: 'room:error',
            message: 'Trop de requêtes de salon. Patiente quelques secondes.',
          });
          return;
        }
        if (currentRoom) removePlayerFromRoom(currentRoom, playerId);

        if (rooms.size >= MAX_ROOMS) {
          for (const [existingCode, existingRoom] of rooms.entries()) {
            const hasConnected = Array.from(existingRoom.players.values()).some((p) => p.connected);
            if (!hasConnected) {
              clearRoomWaitTimer(existingRoom);
              if (existingRoom.countdownTimer) clearTimeout(existingRoom.countdownTimer);
              rooms.delete(existingCode);
            }
          }
          if (rooms.size >= MAX_ROOMS) {
            sendJson(ws, {
              type: 'room:error',
              message: 'Serveur de régates complet pour le moment. Réessaie dans un instant.',
            });
            return;
          }
        }

        let code = msg.requestedCode ? sanitizeRoomCode(msg.requestedCode) : '';
        if (code.length < 3 || rooms.has(code)) {
          do {
            code = generateRoomCode(4);
          } while (rooms.has(code));
        }

        const rawSettings =
          msg.settings && typeof msg.settings === 'object'
            ? msg.settings
            : ({} as Partial<MultiplayerRoomSettings>);

        const waitDurationSec =
          typeof rawSettings.waitDurationSec === 'number' &&
          Number.isFinite(rawSettings.waitDurationSec)
            ? Math.max(0, Math.min(180, Math.round(rawSettings.waitDurationSec)))
            : 0;

        const room: ServerRoom = {
          code,
          phase: 'lobby',
          hostId: playerId,
          heatNumber: 1,
          heatScored: false,
          settings: {
            spotId: sanitizeSpotId(rawSettings.spotId, 'lestrevet'),
            courseMode:
              rawSettings.courseMode === 'triangle' ||
              rawSettings.courseMode === 'test_2' ||
              rawSettings.courseMode === 'test_3' ||
              rawSettings.courseMode === 'isrr_banane' ||
              rawSettings.courseMode === 'isrr_trapeze'
                ? rawSettings.courseMode
                : 'banane',
            laps: Math.max(1, Math.min(5, Math.round(Number(rawSettings.laps) || 2))),
            windKts: Math.max(4, Math.min(40, Number(rawSettings.windKts) || 14)),
            windDirDeg: ((Number(rawSettings.windDirDeg) || 295) % 360 + 360) % 360,
            sandType: sanitizeSandType(rawSettings.sandType, 'lisse'),
            waitDurationSec,
            isPublic: rawSettings.isPublic !== false,
          },
          waitEndsAtMs: null,
          waitTimer: null,
          countdownEndsAtMs: null,
          raceStartedAtMs: null,
          countdownTimer: null,
          lastEvent: null,
          eventSeq: 0,
          chatMessages: [],
          chatSeq: 0,
          players: new Map(),
        };

        const player = makeDefaultPlayer(
          playerId,
          ws,
          msg.profile,
          true,
          0,
          room.settings.courseMode,
        );
        room.players.set(playerId, player);
        rooms.set(code, room);
        currentRoom = room;

        if (waitDurationSec > 0) {
          scheduleRoomWaitTimer(room, waitDurationSec);
        }

        sendJson(ws, {
          type: 'room:joined',
          playerId,
          reconnectToken: player.reconnectToken,
          snapshot: buildSnapshot(room),
        });
        return;
      }

      if (msg.type === 'room:rejoin') {
        if (!rateLimiter.allow('room_ctrl', 12, 30_000)) return;
        const code = sanitizeRoomCode(msg.code || '');
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, {
            type: 'room:error',
            message: `Salon "${code || '?'}" introuvable ou expiré.`,
          });
          return;
        }
        const existing = room.players.get(msg.playerId);
        if (existing) {
          if (!safeTokenEqual(existing.reconnectToken, msg.reconnectToken)) {
            sendJson(ws, {
              type: 'room:error',
              message: 'Reconnexion refusée : jeton de session invalide. Rejoins le salon normalement.',
            });
            return;
          }
          if (existing.disconnectTimer) {
            clearTimeout(existing.disconnectTimer);
            existing.disconnectTimer = null;
          }
          if (existing.ws && existing.ws !== ws && existing.ws.readyState === WebSocket.OPEN) {
            try {
              existing.ws.close();
            } catch {
              // ignore
            }
          }
          playerId = existing.id;
          existing.ws = ws;
          existing.connected = true;
          const nextProfile = sanitizeProfile(msg.profile, existing);
          existing.name = nextProfile.name;
          existing.hullColor = nextProfile.hullColor;
          existing.sailPrimaryColor = nextProfile.sailPrimaryColor;
          existing.sailAccentColor = nextProfile.sailAccentColor;
          existing.sailNumber = nextProfile.sailNumber;
          existing.sailSizeId = nextProfile.sailSizeId;
          currentRoom = room;

          sendJson(ws, {
            type: 'room:joined',
            playerId,
            reconnectToken: existing.reconnectToken,
            snapshot: buildSnapshot(room),
          });
          broadcastSnapshot(room, playerId);
          return;
        }

        // Player expired from grace period: re-add cleanly if room still has space
        if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
          sendJson(ws, {
            type: 'room:error',
            message: 'Ce salon de course est complet (12 chars maximum).',
          });
          return;
        }
        const rejoined = makeDefaultPlayer(
          playerId,
          ws,
          msg.profile,
          false,
          room.players.size,
          room.settings.courseMode,
        );
        room.players.set(playerId, rejoined);
        assignGridSlots(room);
        currentRoom = room;
        setRoomEvent(room, 'joined', rejoined.name);
        sendJson(ws, {
          type: 'room:joined',
          playerId,
          reconnectToken: rejoined.reconnectToken,
          snapshot: buildSnapshot(room),
        });
        broadcastSnapshot(room, playerId);
        return;
      }

      if (msg.type === 'room:join') {
        if (!rateLimiter.allow('room_ctrl', 12, 30_000)) {
          sendJson(ws, {
            type: 'room:error',
            message: 'Trop de tentatives. Patiente quelques secondes.',
          });
          return;
        }
        if (currentRoom) removePlayerFromRoom(currentRoom, playerId);

        const code = sanitizeRoomCode(msg.code || '');
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, {
            type: 'room:error',
            message: `Salon "${code || '?'}" introuvable. Vérifie le code auprès de l'organisateur.`,
          });
          return;
        }
        if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
          sendJson(ws, {
            type: 'room:error',
            message: 'Ce salon de course est complet (12 chars maximum).',
          });
          return;
        }

        const player = makeDefaultPlayer(
          playerId,
          ws,
          msg.profile,
          false,
          room.players.size,
          room.settings.courseMode,
        );
        room.players.set(playerId, player);
        assignGridSlots(room);
        currentRoom = room;
        setRoomEvent(room, 'joined', player.name);

        // Latency buffer: guarantee newly joined pilots at least 25s before auto-start so 3rd/4th/5th
        // players have comfortable time to connect, or start a 45s boarding timer if previous wait expired.
        if (room.phase === 'lobby') {
          if (room.waitEndsAtMs !== null) {
            const remMs = room.waitEndsAtMs - Date.now();
            if (remMs < MIN_JOIN_BUFFER_MS) {
              scheduleRoomWaitTimer(room, Math.ceil(MIN_JOIN_BUFFER_MS / 1000));
            }
          } else if (room.settings.waitDurationSec > 0 && room.players.size >= 2) {
            scheduleRoomWaitTimer(room, Math.min(room.settings.waitDurationSec, 45));
          }
        }

        sendJson(ws, {
          type: 'room:joined',
          playerId,
          reconnectToken: player.reconnectToken,
          snapshot: buildSnapshot(room),
        });
        broadcastSnapshot(room, playerId);
        return;
      }

      if (!currentRoom) return;
      const room = currentRoom;
      const player = room.players.get(playerId);
      if (!player) return;

      if (msg.type === 'room:update_settings') {
        if (room.hostId !== playerId) return;
        const s = msg.settings && typeof msg.settings === 'object' ? msg.settings : null;
        if (!s) return;
        if (s.spotId !== undefined) room.settings.spotId = sanitizeSpotId(s.spotId, room.settings.spotId);
        if (
          s.courseMode === 'banane' ||
          s.courseMode === 'triangle' ||
          s.courseMode === 'test_2' ||
          s.courseMode === 'test_3' ||
          s.courseMode === 'isrr_banane' ||
          s.courseMode === 'isrr_trapeze'
        ) {
          room.settings.courseMode = s.courseMode;
        }
        if (typeof s.laps === 'number' && Number.isFinite(s.laps)) {
          room.settings.laps = Math.max(1, Math.min(5, Math.round(s.laps)));
        }
        if (typeof s.windKts === 'number' && Number.isFinite(s.windKts)) {
          room.settings.windKts = Math.max(4, Math.min(40, s.windKts));
        }
        if (typeof s.windDirDeg === 'number' && Number.isFinite(s.windDirDeg)) {
          room.settings.windDirDeg = ((s.windDirDeg % 360) + 360) % 360;
        }
        if (s.sandType !== undefined) {
          room.settings.sandType = sanitizeSandType(s.sandType, room.settings.sandType);
        }
        if (typeof s.isPublic === 'boolean') {
          room.settings.isPublic = s.isPublic;
        }
        if (typeof s.waitDurationSec === 'number' && Number.isFinite(s.waitDurationSec)) {
          const nextWait = Math.max(0, Math.min(180, Math.round(s.waitDurationSec)));
          room.settings.waitDurationSec = nextWait;
          if (room.phase === 'lobby') {
            scheduleRoomWaitTimer(room, nextWait > 0 ? nextWait : null);
          }
        }
        broadcastSnapshot(room);
        return;
      }

      if (msg.type === 'room:set_wait') {
        if (room.hostId !== playerId || room.phase !== 'lobby') return;
        if (msg.waitSec === null || msg.waitSec <= 0) {
          room.settings.waitDurationSec = 0;
          clearRoomWaitTimer(room);
        } else {
          const hadWait = room.waitEndsAtMs !== null;
          scheduleRoomWaitTimer(room, msg.waitSec);
          setRoomEvent(room, hadWait ? 'wait_extended' : 'wait_started', player.name);
        }
        broadcastSnapshot(room);
        return;
      }

      if (msg.type === 'room:start_race') {
        if (room.hostId !== playerId) return;
        // Prevent accidental mid-race restarts unless explicitly forced by host confirmation
        if ((room.phase === 'countdown' || room.phase === 'running') && !msg.force) {
          return;
        }
        startRoomCountdown(room, msg.countdownSec ?? 5, player.name);
        return;
      }

      if (msg.type === 'room:return_lobby') {
        if (room.hostId !== playerId) return;
        if (room.countdownTimer) {
          clearTimeout(room.countdownTimer);
          room.countdownTimer = null;
        }
        clearRoomWaitTimer(room);
        const hadScoredOrFinished =
          room.phase === 'finished' ||
          Array.from(room.players.values()).some((p) => p.finished);
        if (hadScoredOrFinished) {
          scoreCompletedHeat(room);
          room.heatNumber += 1;
        }
        room.heatScored = false;
        room.phase = 'lobby';
        room.countdownEndsAtMs = null;
        room.raceStartedAtMs = null;
        const gridOrigin = getMultiplayerGridOrigin(room.settings.courseMode);
        for (const p of room.players.values()) {
          const pose = computeGridStartPose(
            gridOrigin.startX,
            gridOrigin.startZ,
            gridOrigin.nextX,
            gridOrigin.nextZ,
            p.gridSlot,
          );
          p.x = pose.x;
          p.z = pose.z;
          p.vx = 0;
          p.vz = 0;
          p.headingRad = pose.headingRad;
          p.speedKmh = 0;
          p.ready = false;
          p.finished = false;
          p.finishTimeSec = null;
          p.progressScore = 0;
        }
        if (room.settings.waitDurationSec > 0) {
          scheduleRoomWaitTimer(room, room.settings.waitDurationSec);
        }
        broadcastSnapshot(room);
        return;
      }

      if (msg.type === 'player:ready') {
        if (room.phase !== 'lobby') return;
        player.ready = Boolean(msg.ready);
        const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected);
        const allReady =
          connectedPlayers.length >= 2 && connectedPlayers.every((p) => p.ready);
        if (allReady) {
          setRoomEvent(room, 'all_ready', player.name);
        } else if (player.ready) {
          setRoomEvent(room, 'ready', player.name);
        }
        broadcastSnapshot(room);
        return;
      }

      if (msg.type === 'room:chat') {
        if (!rateLimiter.allow('chat', 6, 10_000)) return;
        const text = sanitizeChatText(msg.text || '');
        if (!text) return;
        room.chatSeq += 1;
        const chatMsg: RaceChatMessage = {
          id: room.chatSeq,
          playerId: player.id,
          senderName: player.name,
          hullColor: player.hullColor,
          text,
          atMs: Date.now(),
        };
        room.chatMessages.push(chatMsg);
        if (room.chatMessages.length > 20) {
          room.chatMessages.splice(0, room.chatMessages.length - 20);
        }
        broadcastChatMessage(room, chatMsg);
        // Helpful shortcut: tapping "Prêt !" quick-chat while in lobby also marks pilot ready
        if (room.phase === 'lobby' && !player.ready && /^pr[eê]t\b/i.test(text)) {
          player.ready = true;
          const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected);
          const allReady =
            connectedPlayers.length >= 2 && connectedPlayers.every((p) => p.ready);
          setRoomEvent(room, allReady ? 'all_ready' : 'ready', player.name);
          broadcastSnapshot(room);
        }
        return;
      }

      if (msg.type === 'player:profile') {
        const nextProfile = sanitizeProfile(msg.profile, player);
        player.name = nextProfile.name;
        player.hullColor = nextProfile.hullColor;
        player.sailPrimaryColor = nextProfile.sailPrimaryColor;
        player.sailAccentColor = nextProfile.sailAccentColor;
        player.sailNumber = nextProfile.sailNumber;
        player.sailSizeId = nextProfile.sailSizeId;
        broadcastSnapshot(room);
        return;
      }

      if (msg.type === 'player:state') {
        if (!rateLimiter.allow('state', 40, 1_000)) return;
        const st = msg.state;
        if (!st || typeof st !== 'object') return;
        const clampNum = (v: unknown, min: number, max: number, fb: number): number =>
          typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;

        player.x = clampNum(st.x, -2500, 2500, player.x);
        player.z = clampNum(st.z, -2500, 2500, player.z);
        player.vx = clampNum(st.vx, -60, 60, 0);
        player.vz = clampNum(st.vz, -60, 60, 0);
        player.headingRad = clampNum(st.headingRad, -Math.PI * 4, Math.PI * 4, 0);
        player.heelRad = clampNum(st.heelRad, -Math.PI / 2, Math.PI / 2, 0);
        player.boomAngleRad = clampNum(st.boomAngleRad, -Math.PI, Math.PI, 0);
        player.steerRad = clampNum(st.steerRad, -1.5, 1.5, 0);
        player.speedKmh = clampNum(st.speedKmh, 0, 150, 0);
        player.sheetTrim = clampNum(st.sheetTrim, 0, 1, 0.5);
        player.luffing = Boolean(st.luffing);
        player.currentLap = Math.max(1, Math.min(10, Math.round(clampNum(st.currentLap, 1, 10, 1))));
        player.nextMarkIndex = Math.max(
          0,
          Math.min(12, Math.round(clampNum(st.nextMarkIndex, 0, 12, 1))),
        );
        player.progressScore = clampNum(st.progressScore, 0, 1_000_000, 0);
        player.lastUpdatedMs = Date.now();

        const sanitizedState = {
          x: player.x,
          z: player.z,
          vx: player.vx,
          vz: player.vz,
          headingRad: player.headingRad,
          heelRad: player.heelRad,
          boomAngleRad: player.boomAngleRad,
          steerRad: player.steerRad,
          speedKmh: player.speedKmh,
          sheetTrim: player.sheetTrim,
          luffing: player.luffing,
          currentLap: player.currentLap,
          nextMarkIndex: player.nextMarkIndex,
          progressScore: player.progressScore,
        };

        const deltaPayload = JSON.stringify({
          type: 'player:delta',
          playerId,
          state: sanitizedState,
          sentAtMs: player.lastUpdatedMs,
        } satisfies ServerToClientMessage);

        for (const other of room.players.values()) {
          if (other.id !== playerId) {
            sendRawSafe(other.ws, deltaPayload);
          }
        }
        return;
      }

      if (msg.type === 'player:finish') {
        if (room.phase !== 'running' || player.finished) return;
        const check = validateRaceFinishTime(
          room.raceStartedAtMs,
          msg.finishTimeSec,
          room.settings.laps,
        );
        if (!check.valid) return;
        player.finished = true;
        player.finishTimeSec = check.finishTimeSec;

        const allFinished = Array.from(room.players.values()).every((p) => p.finished || !p.connected);
        if (allFinished) {
          room.phase = 'finished';
          scoreCompletedHeat(room);
        }
        broadcastSnapshot(room);
        return;
      }

      if (msg.type === 'room:leave') {
        removePlayerFromRoom(room, playerId);
        currentRoom = null;
      }
      } catch {
        // Ignore malformed client frames cleanly so one bad socket can never impact other rooms
      }
    });

    ws.on('close', () => {
      if (currentRoom) {
        const p = currentRoom.players.get(playerId);
        // Only mark disconnected if this socket is still the player's active socket
        if (p && p.ws === ws) {
          markPlayerTemporarilyDisconnected(currentRoom, playerId);
        }
        currentRoom = null;
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CVBM Simulator + Multiplayer Race Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
