import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import {
  type ClientToServerMessage,
  type MultiplayerProfile,
  type MultiplayerRoomSettings,
  type MultiplayerTransportKind,
  type PublicRoomSummary,
  type RaceChatMessage,
  type RaceKinematicsPayload,
  type RacePlayerState,
  type RaceRoomEventKind,
  type RaceRoomSnapshot,
  type ServerToClientMessage,
  computeGridStartPose,
  generateRoomCode,
  getMultiplayerGridOrigin,
  sanitizeChatText,
  sanitizePilotName,
  sanitizeRoomCode,
  sortRaceStandings,
} from './multiplayerTypes';

export interface MultiplayerClientCallbacks {
  onSnapshot: (snapshot: RaceRoomSnapshot | null, localPlayerId: string | null) => void;
  onRemoteDelta: (playerId: string, state: RaceKinematicsPayload, sentAtMs: number) => void;
  onChatMessage?: (message: RaceChatMessage) => void;
  onStatusChange: (status: {
    connected: boolean;
    connecting: boolean;
    transport: MultiplayerTransportKind;
    error: string | null;
  }) => void;
}

const PEER_PREFIX = 'cvbm-race-29-';
const MAX_PLAYERS = 12;
const MIN_JOIN_BUFFER_MS = 25_000;
const WS_PING_INTERVAL_MS = 8_000;
const MAX_WS_RECONNECT_ATTEMPTS = 12;
const PEER_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

class WsRoomJoinError extends Error {
  public readonly notFound: boolean;
  constructor(message: string, notFound = false) {
    super(message);
    this.notFound = notFound;
  }
}

export class MultiplayerRaceClient {
  private callbacks: MultiplayerClientCallbacks;
  private transport: MultiplayerTransportKind = 'offline';
  private ws: WebSocket | null = null;
  private peer: Peer | null = null;
  private hostConnections = new Map<string, DataConnection>();
  private guestConnection: DataConnection | null = null;

  private localPlayerId: string | null = null;
  private snapshot: RaceRoomSnapshot | null = null;
  private hostCountdownTimer: ReturnType<typeof setTimeout> | null = null;
  private hostWaitTimer: ReturnType<typeof setTimeout> | null = null;
  private wsPingTimer: ReturnType<typeof setInterval> | null = null;
  private wsReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private wsReconnectAttempt = 0;
  private intentionalDisconnect = false;
  private activeSession: {
    code: string;
    playerId: string;
    reconnectToken?: string;
    profile: MultiplayerProfile;
  } | null = null;
  private lastProfile: MultiplayerProfile | null = null;
  private lastErrorMessage: string | null = null;
  private p2pEventSeq = 0;
  private p2pChatSeq = 0;
  private p2pHeatScored = false;

  private lastStateSentMs = 0;
  private serverClockOffsetMs = 0;
  private lastRttMs: number | null = null;

  private boundVisibilityHandler: (() => void) | null = null;
  private boundOnlineHandler: (() => void) | null = null;

  constructor(callbacks: MultiplayerClientCallbacks) {
    this.callbacks = callbacks;
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      this.boundVisibilityHandler = () => {
        if (document.visibilityState === 'visible') {
          this.handleForegroundResume();
        }
      };
      this.boundOnlineHandler = () => {
        this.handleForegroundResume();
      };
      document.addEventListener('visibilitychange', this.boundVisibilityHandler);
      window.addEventListener('online', this.boundOnlineHandler);
    }
  }

  public getLocalPlayerId(): string | null {
    return this.localPlayerId;
  }

  public getSnapshot(): RaceRoomSnapshot | null {
    return this.snapshot;
  }

  public getTransport(): MultiplayerTransportKind {
    return this.transport;
  }

  /** Adjusted current server/host timestamp in ms for synchronized countdowns */
  public getSyncedNowMs(): number {
    return Date.now() + this.serverClockOffsetMs;
  }

  public getRttMs(): number | null {
    return this.lastRttMs;
  }

  public async fetchPublicRooms(): Promise<PublicRoomSummary[]> {
    if (typeof window === 'undefined' || window.location.hostname.endsWith('github.io')) {
      return [];
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch('/api/race-rooms', {
        signal: controller.signal,
        cache: 'no-store',
      });
      window.clearTimeout(timer);
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: PublicRoomSummary[] };
      return Array.isArray(data.rooms) ? data.rooms : [];
    } catch {
      window.clearTimeout(timer);
      return [];
    }
  }

  private emitStatus(connected: boolean, connecting: boolean, error: string | null = null): void {
    this.lastErrorMessage = error;
    this.callbacks.onStatusChange({
      connected,
      connecting,
      transport: this.transport,
      error,
    });
  }

  private safeSendP2P(conn: DataConnection | null | undefined, msg: ServerToClientMessage | ClientToServerMessage): void {
    if (!conn || !conn.open) return;
    try {
      conn.send(msg);
    } catch {
      // Ignore transient WebRTC DataChannel errors so other peers in the 3+ player loop still receive updates
    }
  }

  private handleForegroundResume(): void {
    if (this.intentionalDisconnect) return;
    if (this.transport === 'ws' && this.activeSession) {
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
        this.wsReconnectAttempt = 0;
        this.scheduleWsReconnect(150);
      } else if (this.ws.readyState === WebSocket.OPEN) {
        this.sendWs({ type: 'ping' });
      }
    } else if (this.transport === 'p2p' && this.peer && this.peer.disconnected && !this.peer.destroyed) {
      try {
        this.peer.reconnect();
      } catch {
        // ignore
      }
    }
  }

  private async probeRaceServerOnce(timeoutMs: number): Promise<boolean> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch('/api/race-health', {
        signal: controller.signal,
        cache: 'no-store',
      });
      window.clearTimeout(timer);
      if (!res.ok) return false;
      const json = (await res.json()) as { ok?: boolean };
      return Boolean(json.ok);
    } catch {
      window.clearTimeout(timer);
      return false;
    }
  }

  private async hasLocalRaceServer(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (window.location.hostname.endsWith('github.io')) return false;

    // Generous timeout + 1 retry so mobile 4G/5G never splits off onto P2P when WS server is live
    if (await this.probeRaceServerOnce(4500)) return true;
    await new Promise((r) => window.setTimeout(r, 400));
    return this.probeRaceServerOnce(4500);
  }

  private stopWsTimers(): void {
    if (this.wsPingTimer) {
      clearInterval(this.wsPingTimer);
      this.wsPingTimer = null;
    }
    if (this.wsReconnectTimer) {
      clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }
  }

  private cleanupTransports(preserveSession = false): void {
    this.stopWsTimers();
    if (this.hostCountdownTimer) {
      clearTimeout(this.hostCountdownTimer);
      this.hostCountdownTimer = null;
    }
    if (this.hostWaitTimer) {
      clearTimeout(this.hostWaitTimer);
      this.hostWaitTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        this.ws.onopen = null;
        this.ws.close();
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
    for (const conn of this.hostConnections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.hostConnections.clear();
    if (this.guestConnection) {
      try {
        this.guestConnection.close();
      } catch {
        // ignore
      }
      this.guestConnection = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    if (!preserveSession) {
      this.activeSession = null;
      this.localPlayerId = null;
      this.snapshot = null;
      this.transport = 'offline';
      this.wsReconnectAttempt = 0;
    }
  }

  private startWsPing(): void {
    if (this.wsPingTimer) clearInterval(this.wsPingTimer);
    this.wsPingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendWs({ type: 'ping', clientSentMs: Date.now() });
      }
    }, WS_PING_INTERVAL_MS);
  }

  private scheduleWsReconnect(delayOverrideMs?: number): void {
    if (this.intentionalDisconnect || !this.activeSession) return;
    if (this.wsReconnectTimer) {
      clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }
    if (this.wsReconnectAttempt >= MAX_WS_RECONNECT_ATTEMPTS) {
      this.activeSession = null;
      this.snapshot = null;
      this.localPlayerId = null;
      this.transport = 'offline';
      this.emitStatus(false, false, 'Connexion au salon interrompue. Réessaie de rejoindre.');
      this.callbacks.onSnapshot(null, null);
      return;
    }

    const backoffTable = [600, 1200, 2000, 3000, 4500, 5000];
    const delay =
      delayOverrideMs ??
      backoffTable[Math.min(this.wsReconnectAttempt, backoffTable.length - 1)];
    this.wsReconnectAttempt += 1;
    this.emitStatus(false, true, null);

    this.wsReconnectTimer = setTimeout(() => {
      this.wsReconnectTimer = null;
      const session = this.activeSession;
      if (!session || this.intentionalDisconnect) return;
      void this.connectWebSocketAndSend({
        type: 'room:rejoin',
        code: session.code,
        playerId: session.playerId,
        reconnectToken: session.reconnectToken,
        profile: this.lastProfile ?? session.profile,
      }).catch(() => {
        this.scheduleWsReconnect();
      });
    }, delay);
  }

  private handleServerMessage(msg: ServerToClientMessage): void {
    if (msg.type === 'pong') {
      const now = Date.now();
      if (typeof msg.clientSentMs === 'number' && Number.isFinite(msg.clientSentMs)) {
        const rtt = Math.max(0, now - msg.clientSentMs);
        this.lastRttMs = rtt;
        this.serverClockOffsetMs = msg.serverTimeMs - (msg.clientSentMs + rtt * 0.5);
      } else {
        this.serverClockOffsetMs = msg.serverTimeMs - now;
      }
      return;
    }

    if (msg.type === 'room:joined') {
      this.wsReconnectAttempt = 0;
      this.localPlayerId = msg.playerId;
      this.serverClockOffsetMs = msg.snapshot.serverTimeMs - Date.now();
      this.snapshot = msg.snapshot;
      if (this.transport === 'ws' && this.lastProfile) {
        this.activeSession = {
          code: msg.snapshot.code,
          playerId: msg.playerId,
          reconnectToken: msg.reconnectToken ?? this.activeSession?.reconnectToken,
          profile: this.lastProfile,
        };
      }
      this.emitStatus(true, false, null);
      this.callbacks.onSnapshot(this.snapshot, this.localPlayerId);
      return;
    }

    if (msg.type === 'room:snapshot') {
      this.serverClockOffsetMs = msg.snapshot.serverTimeMs - Date.now();
      this.snapshot = msg.snapshot;
      this.callbacks.onSnapshot(this.snapshot, this.localPlayerId);
      return;
    }

    if (msg.type === 'room:chat') {
      if (this.snapshot) {
        const existing = this.snapshot.chatMessages ?? [];
        if (!existing.some((c) => c.id === msg.message.id)) {
          this.snapshot = {
            ...this.snapshot,
            chatMessages: [...existing, msg.message].slice(-20),
          };
          this.callbacks.onSnapshot(this.snapshot, this.localPlayerId);
        }
      }
      this.callbacks.onChatMessage?.(msg.message);
      return;
    }

    if (msg.type === 'player:delta') {
      if (this.snapshot) {
        const target = this.snapshot.players.find((p) => p.id === msg.playerId);
        if (target) {
          Object.assign(target, msg.state, { lastUpdatedMs: msg.sentAtMs });
        }
      }
      this.callbacks.onRemoteDelta(msg.playerId, msg.state, msg.sentAtMs);
      return;
    }

    if (msg.type === 'room:error') {
      // Room no longer exists or full -> stop reconnecting
      this.activeSession = null;
      this.snapshot = null;
      this.localPlayerId = null;
      this.stopWsTimers();
      this.emitStatus(false, false, msg.message);
      this.callbacks.onSnapshot(null, null);
    }
  }

  private sendWs(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        // Ignore transient write failures; close handler will trigger auto-reconnect
      }
    }
  }

  private connectWebSocketAndSend(
    firstMessage: ClientToServerMessage,
    waitForJoinAck = false,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.ws) {
        try {
          this.ws.onclose = null;
          this.ws.onerror = null;
          this.ws.onmessage = null;
          this.ws.onopen = null;
          this.ws.close();
        } catch {
          // ignore
        }
        this.ws = null;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws/race`;
      const ws = new WebSocket(url);
      this.ws = ws;
      this.transport = 'ws';

      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch {
            // ignore
          }
          reject(new Error('Délai dépassé pour le serveur de course.'));
        }
      }, 8500);

      ws.onopen = () => {
        this.startWsPing();
        try {
          ws.send(JSON.stringify(firstMessage));
        } catch {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            reject(new Error('Impossible d’envoyer la demande au serveur de course.'));
          }
          return;
        }
        if (!waitForJoinAck && !settled) {
          settled = true;
          window.clearTimeout(timeout);
          resolve();
        }
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as ServerToClientMessage;
          if (waitForJoinAck && !settled) {
            if (parsed.type === 'room:joined') {
              settled = true;
              window.clearTimeout(timeout);
              this.handleServerMessage(parsed);
              resolve();
              return;
            }
            if (parsed.type === 'room:error') {
              settled = true;
              window.clearTimeout(timeout);
              const isNotFound = /introuvable/i.test(parsed.message);
              // Do not emit premature error if caller will fall back to P2P
              if (!isNotFound) {
                this.handleServerMessage(parsed);
              }
              reject(new WsRoomJoinError(parsed.message, isNotFound));
              return;
            }
          }
          this.handleServerMessage(parsed);
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          reject(new Error('Impossible de joindre le serveur WebSocket.'));
        }
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.ws = null;
          if (this.wsPingTimer) {
            clearInterval(this.wsPingTimer);
            this.wsPingTimer = null;
          }
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            reject(new Error('Connexion fermée par le serveur de course.'));
            return;
          }
          // Auto-reconnect seamlessly if dropped unexpectedly (e.g. phone switched to WhatsApp)
          if (!this.intentionalDisconnect && this.activeSession) {
            this.scheduleWsReconnect();
          } else {
            this.snapshot = null;
            this.localPlayerId = null;
            this.transport = 'offline';
            // Preserve any server-reported room:error instead of clearing it on socket close
            this.emitStatus(false, false, this.lastErrorMessage);
            this.callbacks.onSnapshot(null, null);
          }
        }
      };
    });
  }

  // =========================================================================
  // P2P WebRTC Fallback (PeerJS) for GitHub Pages Static Hosting
  // =========================================================================

  private makeDefaultPlayer(
    id: string,
    profile: MultiplayerProfile,
    isHost: boolean,
    gridSlot: number,
    courseMode: MultiplayerRoomSettings['courseMode'],
  ): RacePlayerState {
    const origin = getMultiplayerGridOrigin(courseMode);
    const pose = computeGridStartPose(
      origin.startX,
      origin.startZ,
      origin.nextX,
      origin.nextZ,
      gridSlot,
    );
    return {
      id,
      connected: true,
      ready: false,
      name: sanitizePilotName(profile.name),
      hullColor: profile.hullColor || '#1162c7',
      sailPrimaryColor: profile.sailPrimaryColor || '#1162c7',
      sailAccentColor: profile.sailAccentColor || '#f8fafc',
      sailNumber: (profile.sailNumber || '29').slice(0, 6),
      sailSizeId: profile.sailSizeId || '4.5',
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

  private p2pScoreCompletedHeat(): void {
    if (!this.snapshot || this.p2pHeatScored) return;
    if (!this.snapshot.players.some((p) => p.finished)) return;
    const ranked = sortRaceStandings(this.snapshot.players);
    ranked.forEach((rp, idx) => {
      const target = this.snapshot?.players.find((p) => p.id === rp.id);
      if (!target) return;
      const rank = idx + 1;
      target.seriesPoints += rank;
      target.racesCompleted += 1;
      target.lastHeatRank = rank;
      if (rank === 1 && target.finished) target.wins += 1;
    });
    this.p2pHeatScored = true;
  }

  private p2pBroadcastChat(sender: RacePlayerState, rawText: string): void {
    if (!this.snapshot) return;
    const text = sanitizeChatText(rawText);
    if (!text) return;
    this.p2pChatSeq += 1;
    const chatMsg: RaceChatMessage = {
      id: this.p2pChatSeq,
      playerId: sender.id,
      senderName: sender.name,
      hullColor: sender.hullColor,
      text,
      atMs: Date.now(),
    };
    this.snapshot.chatMessages = [...(this.snapshot.chatMessages ?? []), chatMsg].slice(-20);
    const wire: ServerToClientMessage = { type: 'room:chat', message: chatMsg };
    for (const conn of this.hostConnections.values()) {
      this.safeSendP2P(conn, wire);
    }
    this.callbacks.onChatMessage?.(chatMsg);
    if (this.snapshot.phase === 'lobby' && !sender.ready && /^pr[eê]t\b/i.test(text)) {
      sender.ready = true;
      const allReady =
        this.snapshot.players.length >= 2 && this.snapshot.players.every((p) => p.ready);
      this.p2pSetEvent(allReady ? 'all_ready' : 'ready', sender.name);
      this.p2pHostBroadcastSnapshot();
    } else {
      this.callbacks.onSnapshot(this.snapshot, this.localPlayerId);
    }
  }

  private p2pSetEvent(kind: RaceRoomEventKind, actorName?: string): void {
    if (!this.snapshot) return;
    this.p2pEventSeq += 1;
    this.snapshot.lastEvent = {
      id: this.p2pEventSeq,
      kind,
      actorName,
      playerCount: this.snapshot.players.length,
      atMs: Date.now(),
    };
  }

  private p2pClearWaitTimer(): void {
    if (this.hostWaitTimer) {
      clearTimeout(this.hostWaitTimer);
      this.hostWaitTimer = null;
    }
    if (this.snapshot) {
      this.snapshot.waitEndsAtMs = null;
    }
  }

  private p2pScheduleWaitTimer(waitSec: number | null): void {
    if (this.hostWaitTimer) {
      clearTimeout(this.hostWaitTimer);
      this.hostWaitTimer = null;
    }
    if (!this.snapshot || !waitSec || waitSec <= 0 || this.snapshot.phase !== 'lobby') {
      if (this.snapshot) this.snapshot.waitEndsAtMs = null;
      return;
    }
    const clampedSec = Math.max(5, Math.min(300, Math.round(waitSec)));
    const durationMs = clampedSec * 1000;
    this.snapshot.waitEndsAtMs = Date.now() + durationMs;

    this.hostWaitTimer = setTimeout(() => {
      this.hostWaitTimer = null;
      if (!this.snapshot || this.snapshot.phase !== 'lobby') return;
      this.snapshot.waitEndsAtMs = null;
      if (this.snapshot.players.length >= 2) {
        this.startRace(5);
      } else {
        this.p2pSetEvent('waiting_more');
        this.p2pHostBroadcastSnapshot();
      }
    }, durationMs);
  }

  private p2pHostBroadcastSnapshot(excludeGuestId?: string): void {
    if (!this.snapshot) return;
    this.snapshot = {
      ...this.snapshot,
      serverTimeMs: Date.now(),
      players: this.snapshot.players.map((p, idx) => ({ ...p, gridSlot: idx })),
    };
    const msg: ServerToClientMessage = {
      type: 'room:snapshot',
      snapshot: this.snapshot,
    };
    for (const [guestId, conn] of this.hostConnections.entries()) {
      if (excludeGuestId && guestId === excludeGuestId) continue;
      this.safeSendP2P(conn, msg);
    }
    this.callbacks.onSnapshot(this.snapshot, this.localPlayerId);
  }

  private p2pHostHandleGuestMessage(
    senderId: string,
    conn: DataConnection,
    msg: ClientToServerMessage,
  ): void {
    if (!this.snapshot) return;

    if (msg.type === 'room:join') {
      if (this.snapshot.players.length >= MAX_PLAYERS) {
        this.safeSendP2P(conn, {
          type: 'room:error',
          message: 'Ce salon de course est complet (12 chars maximum).',
        } satisfies ServerToClientMessage);
        return;
      }
      const existing = this.snapshot.players.find((p) => p.id === senderId);
      const joinedName = sanitizePilotName(msg.profile.name);
      if (!existing) {
        this.snapshot.players.push(
          this.makeDefaultPlayer(
            senderId,
            msg.profile,
            false,
            this.snapshot.players.length,
            this.snapshot.settings.courseMode,
          ),
        );
        this.p2pSetEvent('joined', joinedName);
      }
      if (this.snapshot.phase === 'lobby') {
        if (this.snapshot.waitEndsAtMs !== null) {
          const remMs = this.snapshot.waitEndsAtMs - Date.now();
          if (remMs < MIN_JOIN_BUFFER_MS) {
            this.p2pScheduleWaitTimer(Math.ceil(MIN_JOIN_BUFFER_MS / 1000));
          }
        } else if (
          this.snapshot.settings.waitDurationSec > 0 &&
          this.snapshot.players.length >= 2
        ) {
          this.p2pScheduleWaitTimer(Math.min(this.snapshot.settings.waitDurationSec, 45));
        }
      }
      // Normalize gridSlot assignments BEFORE sending room:joined so joiner sees exact slot
      this.snapshot = {
        ...this.snapshot,
        serverTimeMs: Date.now(),
        players: this.snapshot.players.map((p, idx) => ({ ...p, gridSlot: idx })),
      };
      this.safeSendP2P(conn, {
        type: 'room:joined',
        playerId: senderId,
        snapshot: this.snapshot,
      } satisfies ServerToClientMessage);
      this.p2pHostBroadcastSnapshot(senderId);
      return;
    }

    const player = this.snapshot.players.find((p) => p.id === senderId);
    if (!player) return;

    if (msg.type === 'player:ready') {
      if (this.snapshot.phase !== 'lobby') return;
      player.ready = Boolean(msg.ready);
      const allReady =
        this.snapshot.players.length >= 2 && this.snapshot.players.every((p) => p.ready);
      if (allReady) {
        this.p2pSetEvent('all_ready', player.name);
      } else if (player.ready) {
        this.p2pSetEvent('ready', player.name);
      }
      this.p2pHostBroadcastSnapshot();
      return;
    }

    if (msg.type === 'room:chat') {
      this.p2pBroadcastChat(player, msg.text);
      return;
    }

    if (msg.type === 'player:profile') {
      player.name = sanitizePilotName(msg.profile.name);
      player.hullColor = msg.profile.hullColor;
      player.sailPrimaryColor = msg.profile.sailPrimaryColor;
      player.sailAccentColor = msg.profile.sailAccentColor;
      player.sailNumber = msg.profile.sailNumber.slice(0, 6);
      player.sailSizeId = msg.profile.sailSizeId;
      this.p2pHostBroadcastSnapshot();
      return;
    }

    if (msg.type === 'player:state') {
      const now = Date.now();
      Object.assign(player, msg.state, { lastUpdatedMs: now });
      const deltaMsg: ServerToClientMessage = {
        type: 'player:delta',
        playerId: senderId,
        state: msg.state,
        sentAtMs: now,
      };
      for (const [otherId, otherConn] of this.hostConnections.entries()) {
        if (otherId !== senderId) {
          this.safeSendP2P(otherConn, deltaMsg);
        }
      }
      this.callbacks.onRemoteDelta(senderId, msg.state, now);
      return;
    }

    if (msg.type === 'player:finish') {
      if (this.snapshot.phase !== 'running' || player.finished) return;
      player.finished = true;
      player.finishTimeSec = msg.finishTimeSec;
      if (this.snapshot.players.every((p) => p.finished)) {
        this.snapshot.phase = 'finished';
        this.p2pScoreCompletedHeat();
      }
      this.p2pHostBroadcastSnapshot();
      return;
    }

    if (msg.type === 'room:leave') {
      if (this.hostConnections.get(senderId) === conn) {
        this.hostConnections.delete(senderId);
      }
      const leavingName = player.name;
      this.snapshot.players = this.snapshot.players.filter((p) => p.id !== senderId);
      this.p2pSetEvent('left', leavingName);
      this.p2pHostBroadcastSnapshot();
    }
  }

  private async loadPeerConstructor(): Promise<typeof Peer> {
    const mod = await import('peerjs');
    return mod.default;
  }

  private async createP2PRoom(
    requestedCode: string | undefined,
    profile: MultiplayerProfile,
    settings: MultiplayerRoomSettings,
  ): Promise<void> {
    let PeerCtor: typeof Peer;
    try {
      PeerCtor = await this.loadPeerConstructor();
    } catch {
      const msg = 'Connexion multijoueur P2P indisponible sur ce navigateur.';
      this.emitStatus(false, false, msg);
      throw new Error(msg);
    }

    return new Promise((resolve, reject) => {
      const code =
        requestedCode && sanitizeRoomCode(requestedCode).length >= 3
          ? sanitizeRoomCode(requestedCode)
          : generateRoomCode(4);
      const hostPeerId = `${PEER_PREFIX}${code}`;

      this.transport = 'p2p';
      let peer: Peer;
      try {
        peer = new PeerCtor(hostPeerId, { debug: 0, config: PEER_ICE_CONFIG });
      } catch {
        const msg = 'WebRTC non disponible sur ce navigateur iOS/mobile.';
        this.emitStatus(false, false, msg);
        reject(new Error(msg));
        return;
      }
      this.peer = peer;

      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Impossible de créer le salon en ligne (délai dépassé).'));
        }
      }, 10_000);

      peer.on('open', (id) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
        }
        this.localPlayerId = id;
        this.p2pHeatScored = false;
        const hostPlayer = this.makeDefaultPlayer(id, profile, true, 0, settings.courseMode);
        const waitDurationSec =
          typeof settings.waitDurationSec === 'number' ? settings.waitDurationSec : 0;
        this.snapshot = {
          code,
          phase: 'lobby',
          hostId: id,
          heatNumber: 1,
          settings: { ...settings, waitDurationSec, isPublic: settings.isPublic !== false },
          waitEndsAtMs: null,
          countdownEndsAtMs: null,
          raceStartedAtMs: null,
          lastEvent: null,
          chatMessages: [],
          players: [hostPlayer],
          serverTimeMs: Date.now(),
        };
        if (waitDurationSec > 0) {
          this.p2pScheduleWaitTimer(waitDurationSec);
        }
        this.emitStatus(true, false, null);
        this.callbacks.onSnapshot(this.snapshot, this.localPlayerId);
        resolve();
      });

      peer.on('connection', (conn) => {
        const guestId = conn.peer;
        this.hostConnections.set(guestId, conn);

        conn.on('data', (data) => {
          if (data && typeof data === 'object' && 'type' in data) {
            this.p2pHostHandleGuestMessage(guestId, conn, data as ClientToServerMessage);
          }
        });

        const onDisconnect = () => {
          if (this.hostConnections.get(guestId) !== conn) return;
          this.hostConnections.delete(guestId);
          if (this.snapshot) {
            const departing = this.snapshot.players.find((p) => p.id === guestId);
            this.snapshot.players = this.snapshot.players.filter((p) => p.id !== guestId);
            if (departing) this.p2pSetEvent('left', departing.name);
            this.p2pHostBroadcastSnapshot();
          }
        };
        conn.on('close', onDisconnect);
        conn.on('error', onDisconnect);
      });

      peer.on('error', (err) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          const msg =
            err.type === 'unavailable-id'
              ? `Le code "${code}" est déjà utilisé. Essaie un autre code.`
              : 'Connexion temps réel indisponible sur ce réseau.';
          this.emitStatus(false, false, msg);
          reject(new Error(msg));
        }
      });
    });
  }

  private async joinP2PRoom(rawCode: string, profile: MultiplayerProfile): Promise<void> {
    let PeerCtor: typeof Peer;
    try {
      PeerCtor = await this.loadPeerConstructor();
    } catch {
      const msg = 'Connexion multijoueur P2P indisponible sur ce navigateur.';
      this.emitStatus(false, false, msg);
      throw new Error(msg);
    }

    const code = sanitizeRoomCode(rawCode);
    if (code.length < 3) {
      const msg = 'Entre un code de salon valide (ex. CVBM).';
      this.emitStatus(false, false, msg);
      throw new Error(msg);
    }

    return new Promise((resolve, reject) => {
      const hostPeerId = `${PEER_PREFIX}${code}`;
      this.transport = 'p2p';
      let peer: Peer;
      try {
        peer = new PeerCtor({ debug: 0, config: PEER_ICE_CONFIG });
      } catch {
        const msg = 'WebRTC non disponible sur ce navigateur iOS/mobile.';
        this.emitStatus(false, false, msg);
        reject(new Error(msg));
        return;
      }
      this.peer = peer;

      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          const msg = `Salon "${code}" introuvable ou organisateur hors ligne.`;
          this.emitStatus(false, false, msg);
          reject(new Error(msg));
        }
      }, 11_000);

      peer.on('open', () => {
        const conn = peer.connect(hostPeerId, { reliable: true });
        this.guestConnection = conn;

        conn.on('open', () => {
          conn.send({
            type: 'room:join',
            code,
            profile,
          } satisfies ClientToServerMessage);
        });

        conn.on('data', (data) => {
          if (data && typeof data === 'object' && 'type' in data) {
            const msg = data as ServerToClientMessage;
            if (msg.type === 'room:joined' && !settled) {
              settled = true;
              window.clearTimeout(timeout);
              resolve();
            } else if (msg.type === 'room:error' && !settled) {
              settled = true;
              window.clearTimeout(timeout);
              reject(new Error(msg.message));
            }
            this.handleServerMessage(msg);
          }
        });

        conn.on('close', () => {
          if (this.guestConnection === conn) {
            this.guestConnection = null;
            this.snapshot = null;
            this.localPlayerId = null;
            this.transport = 'offline';
            this.emitStatus(false, false, 'L’organisateur a fermé le salon.');
            this.callbacks.onSnapshot(null, null);
          }
        });

        conn.on('error', () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            const msg = `Impossible de rejoindre le salon "${code}".`;
            this.emitStatus(false, false, msg);
            reject(new Error(msg));
          }
        });
      });

      peer.on('error', () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          const msg = `Salon "${code}" introuvable. Vérifie le code auprès de l'organisateur.`;
          this.emitStatus(false, false, msg);
          reject(new Error(msg));
        }
      });
    });
  }

  // =========================================================================
  // Unified Public API (WebSocket Primary -> PeerJS WebRTC Fallback)
  // =========================================================================

  public async createRoom(
    profile: MultiplayerProfile,
    settings: MultiplayerRoomSettings,
    requestedCode?: string,
  ): Promise<void> {
    this.intentionalDisconnect = false;
    this.lastProfile = profile;
    this.cleanupTransports();
    this.emitStatus(false, true, null);

    const useWs = await this.hasLocalRaceServer();
    if (useWs) {
      try {
        await this.connectWebSocketAndSend(
          {
            type: 'room:create',
            requestedCode,
            profile,
            settings,
          },
          true,
        );
        return;
      } catch (err) {
        this.cleanupTransports();
        if (err instanceof WsRoomJoinError && !err.notFound) {
          throw err;
        }
      }
    }

    await this.createP2PRoom(requestedCode, profile, settings);
  }

  public async joinRoom(code: string, profile: MultiplayerProfile): Promise<void> {
    const cleanCode = sanitizeRoomCode(code);
    if (cleanCode.length < 3) {
      this.emitStatus(false, false, 'Saisis le code du salon (3 à 6 caractères).');
      return;
    }

    this.intentionalDisconnect = false;
    this.lastProfile = profile;
    this.cleanupTransports();
    this.emitStatus(false, true, null);

    let wsNotFoundMsg: string | null = null;
    const useWs = await this.hasLocalRaceServer();
    if (useWs) {
      try {
        await this.connectWebSocketAndSend(
          {
            type: 'room:join',
            code: cleanCode,
            profile,
          },
          true,
        );
        return;
      } catch (err) {
        this.cleanupTransports();
        if (err instanceof WsRoomJoinError && !err.notFound) {
          // Room exists on WS server but is full or rejected -> surface exact error
          throw err;
        }
        if (err instanceof WsRoomJoinError && err.notFound) {
          wsNotFoundMsg = err.message;
        }
      }
    }

    // Seamless cross-transport fallback: if the host ended up on P2P (or WS was unreachable), find them on PeerJS
    try {
      await this.joinP2PRoom(cleanCode, profile);
    } catch (p2pErr) {
      this.cleanupTransports();
      const finalMsg =
        wsNotFoundMsg ||
        (p2pErr instanceof Error ? p2pErr.message : `Salon "${cleanCode}" introuvable.`);
      this.emitStatus(false, false, finalMsg);
      throw new Error(finalMsg);
    }
  }

  public updateSettings(settings: Partial<MultiplayerRoomSettings>): void {
    if (!this.snapshot || this.snapshot.hostId !== this.localPlayerId) return;

    if (this.transport === 'ws') {
      this.sendWs({ type: 'room:update_settings', settings });
      return;
    }
    if (this.transport === 'p2p') {
      this.snapshot.settings = { ...this.snapshot.settings, ...settings };
      if (typeof settings.waitDurationSec === 'number' && this.snapshot.phase === 'lobby') {
        this.p2pScheduleWaitTimer(settings.waitDurationSec > 0 ? settings.waitDurationSec : null);
      }
      this.p2pHostBroadcastSnapshot();
    }
  }

  public setWaitTimer(waitSec: number | null): void {
    if (!this.snapshot || this.snapshot.hostId !== this.localPlayerId) return;

    if (this.transport === 'ws') {
      this.sendWs({ type: 'room:set_wait', waitSec });
      return;
    }
    if (this.transport === 'p2p' && this.snapshot.phase === 'lobby') {
      if (waitSec === null || waitSec <= 0) {
        this.snapshot.settings.waitDurationSec = 0;
        this.p2pClearWaitTimer();
      } else {
        const hadWait = this.snapshot.waitEndsAtMs !== null;
        this.p2pScheduleWaitTimer(waitSec);
        const me = this.snapshot.players.find((p) => p.id === this.localPlayerId);
        this.p2pSetEvent(hadWait ? 'wait_extended' : 'wait_started', me?.name);
      }
      this.p2pHostBroadcastSnapshot();
    }
  }

  public extendWaitTimer(extraSec = 30): void {
    if (!this.snapshot || this.snapshot.hostId !== this.localPlayerId) return;
    const remSec = this.snapshot.waitEndsAtMs
      ? Math.max(0, Math.ceil((this.snapshot.waitEndsAtMs - this.getSyncedNowMs()) / 1000))
      : 0;
    this.setWaitTimer(remSec + extraSec);
  }

  public setReady(ready: boolean): void {
    if (!this.snapshot || !this.localPlayerId || this.snapshot.phase !== 'lobby') return;

    if (this.transport === 'ws') {
      this.sendWs({ type: 'player:ready', ready });
      return;
    }
    if (this.transport === 'p2p') {
      if (this.snapshot.hostId === this.localPlayerId) {
        const me = this.snapshot.players.find((p) => p.id === this.localPlayerId);
        if (me) {
          me.ready = ready;
          const allReady =
            this.snapshot.players.length >= 2 && this.snapshot.players.every((p) => p.ready);
          if (allReady) this.p2pSetEvent('all_ready', me.name);
          else if (ready) this.p2pSetEvent('ready', me.name);
          this.p2pHostBroadcastSnapshot();
        }
      } else {
        this.safeSendP2P(this.guestConnection, {
          type: 'player:ready',
          ready,
        } satisfies ClientToServerMessage);
      }
    }
  }

  public sendChat(rawText: string): void {
    if (!this.snapshot || !this.localPlayerId) return;
    const text = sanitizeChatText(rawText);
    if (!text) return;

    if (this.transport === 'ws') {
      this.sendWs({ type: 'room:chat', text });
      return;
    }
    if (this.transport === 'p2p') {
      if (this.snapshot.hostId === this.localPlayerId) {
        const me = this.snapshot.players.find((p) => p.id === this.localPlayerId);
        if (me) this.p2pBroadcastChat(me, text);
      } else {
        this.safeSendP2P(this.guestConnection, {
          type: 'room:chat',
          text,
        } satisfies ClientToServerMessage);
      }
    }
  }

  public startRace(countdownSec = 5, force = false): void {
    if (!this.snapshot || this.snapshot.hostId !== this.localPlayerId) return;
    if ((this.snapshot.phase === 'countdown' || this.snapshot.phase === 'running') && !force) {
      return;
    }

    if (this.transport === 'ws') {
      this.sendWs({ type: 'room:start_race', countdownSec, force });
      return;
    }
    if (this.transport === 'p2p') {
      this.p2pClearWaitTimer();
      if (this.hostCountdownTimer) clearTimeout(this.hostCountdownTimer);
      const wasFinished = this.snapshot.phase === 'finished';
      if (wasFinished) {
        this.p2pScoreCompletedHeat();
        this.snapshot.heatNumber += 1;
      }
      this.p2pHeatScored = false;

      const sec = Math.max(3, Math.min(8, Math.round(countdownSec)));
      this.snapshot.phase = 'countdown';
      this.snapshot.countdownEndsAtMs = Date.now() + sec * 1000;
      this.snapshot.raceStartedAtMs = null;
      const gridOrigin = getMultiplayerGridOrigin(this.snapshot.settings.courseMode);
      for (let i = 0; i < this.snapshot.players.length; i++) {
        const p = this.snapshot.players[i];
        p.gridSlot = i;
        const pose = computeGridStartPose(
          gridOrigin.startX,
          gridOrigin.startZ,
          gridOrigin.nextX,
          gridOrigin.nextZ,
          i,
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
      const me = this.snapshot.players.find((p) => p.id === this.localPlayerId);
      this.p2pSetEvent(wasFinished ? 'next_heat' : 'manual_start', me?.name);
      this.p2pHostBroadcastSnapshot();

      this.hostCountdownTimer = setTimeout(() => {
        this.hostCountdownTimer = null;
        if (!this.snapshot) return;
        this.snapshot.phase = 'running';
        this.snapshot.raceStartedAtMs = Date.now();
        this.p2pHostBroadcastSnapshot();
      }, sec * 1000);
    }
  }

  public returnToLobby(): void {
    if (!this.snapshot || this.snapshot.hostId !== this.localPlayerId) return;

    if (this.transport === 'ws') {
      this.sendWs({ type: 'room:return_lobby' });
      return;
    }
    if (this.transport === 'p2p') {
      if (this.hostCountdownTimer) {
        clearTimeout(this.hostCountdownTimer);
        this.hostCountdownTimer = null;
      }
      this.p2pClearWaitTimer();
      const hadFinished =
        this.snapshot.phase === 'finished' || this.snapshot.players.some((p) => p.finished);
      if (hadFinished) {
        this.p2pScoreCompletedHeat();
        this.snapshot.heatNumber += 1;
      }
      this.p2pHeatScored = false;
      this.snapshot.phase = 'lobby';
      this.snapshot.countdownEndsAtMs = null;
      this.snapshot.raceStartedAtMs = null;
      const gridOrigin = getMultiplayerGridOrigin(this.snapshot.settings.courseMode);
      for (let i = 0; i < this.snapshot.players.length; i++) {
        const p = this.snapshot.players[i];
        const pose = computeGridStartPose(
          gridOrigin.startX,
          gridOrigin.startZ,
          gridOrigin.nextX,
          gridOrigin.nextZ,
          i,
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
      if (this.snapshot.settings.waitDurationSec > 0) {
        this.p2pScheduleWaitTimer(this.snapshot.settings.waitDurationSec);
      }
      this.p2pHostBroadcastSnapshot();
    }
  }

  public updateProfile(profile: MultiplayerProfile): void {
    this.lastProfile = profile;
    if (this.activeSession) {
      this.activeSession.profile = profile;
    }
    if (!this.snapshot || !this.localPlayerId) return;

    if (this.transport === 'ws') {
      this.sendWs({ type: 'player:profile', profile });
      return;
    }
    if (this.transport === 'p2p') {
      if (this.snapshot.hostId === this.localPlayerId) {
        const me = this.snapshot.players.find((p) => p.id === this.localPlayerId);
        if (me) {
          me.name = sanitizePilotName(profile.name);
          me.hullColor = profile.hullColor;
          me.sailPrimaryColor = profile.sailPrimaryColor;
          me.sailAccentColor = profile.sailAccentColor;
          me.sailNumber = profile.sailNumber.slice(0, 6);
          me.sailSizeId = profile.sailSizeId;
          this.p2pHostBroadcastSnapshot();
        }
      } else {
        this.safeSendP2P(this.guestConnection, {
          type: 'player:profile',
          profile,
        } satisfies ClientToServerMessage);
      }
    }
  }

  public sendLocalState(state: RaceKinematicsPayload): void {
    if (!this.snapshot || !this.localPlayerId) return;
    const now = performance.now();
    if (now - this.lastStateSentMs < 50) return; // 20 Hz silky network updates
    this.lastStateSentMs = now;

    // Keep local player mirror up to date for instant live standings sorting
    const me = this.snapshot.players.find((p) => p.id === this.localPlayerId);
    if (me) {
      Object.assign(me, state, { lastUpdatedMs: Date.now() });
    }

    if (this.transport === 'ws') {
      this.sendWs({ type: 'player:state', state });
      return;
    }

    if (this.transport === 'p2p') {
      if (this.snapshot.hostId === this.localPlayerId) {
        const deltaMsg: ServerToClientMessage = {
          type: 'player:delta',
          playerId: this.localPlayerId,
          state,
          sentAtMs: Date.now(),
        };
        for (const conn of this.hostConnections.values()) {
          this.safeSendP2P(conn, deltaMsg);
        }
      } else {
        this.safeSendP2P(this.guestConnection, {
          type: 'player:state',
          state,
        } satisfies ClientToServerMessage);
      }
    }
  }

  public reportFinish(finishTimeSec: number): void {
    if (!this.snapshot || !this.localPlayerId) return;

    if (this.transport === 'ws') {
      this.sendWs({ type: 'player:finish', finishTimeSec });
      return;
    }

    if (this.transport === 'p2p') {
      if (this.snapshot.hostId === this.localPlayerId) {
        const me = this.snapshot.players.find((p) => p.id === this.localPlayerId);
        if (me && !me.finished) {
          me.finished = true;
          me.finishTimeSec = finishTimeSec;
          if (this.snapshot.players.every((p) => p.finished)) {
            this.snapshot.phase = 'finished';
            this.p2pScoreCompletedHeat();
          }
          this.p2pHostBroadcastSnapshot();
        }
      } else {
        this.safeSendP2P(this.guestConnection, {
          type: 'player:finish',
          finishTimeSec,
        } satisfies ClientToServerMessage);
      }
    }
  }

  public leaveRoom(): void {
    this.intentionalDisconnect = true;
    if (this.transport === 'ws') {
      this.sendWs({ type: 'room:leave' });
    } else if (this.transport === 'p2p') {
      this.safeSendP2P(this.guestConnection, { type: 'room:leave' } satisfies ClientToServerMessage);
    }
    this.cleanupTransports();
    this.emitStatus(false, false, null);
    this.callbacks.onSnapshot(null, null);
  }

  public dispose(): void {
    if (typeof document !== 'undefined' && this.boundVisibilityHandler) {
      document.removeEventListener('visibilitychange', this.boundVisibilityHandler);
      this.boundVisibilityHandler = null;
    }
    if (typeof window !== 'undefined' && this.boundOnlineHandler) {
      window.removeEventListener('online', this.boundOnlineHandler);
      this.boundOnlineHandler = null;
    }
    this.leaveRoom();
  }
}
