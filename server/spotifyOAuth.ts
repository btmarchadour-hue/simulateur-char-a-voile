import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

export interface SpotifySessionEntry {
  accessToken: string;
  refreshToken: string | null;
  tokenExpiresAtMs: number;
  sessionExpiresAtMs: number;
}

const globalStore = globalThis as typeof globalThis & {
  __spotifyOAuthPendingStates?: Map<string, PendingStateEntry>;
  __spotifyOAuthSessions?: Map<string, SpotifySessionEntry>;
};

const pendingStates = (globalStore.__spotifyOAuthPendingStates ??= new Map());
const sessions = (globalStore.__spotifyOAuthSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
export const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
export const SPOTIFY_SCOPES = [
  'user-read-private',
  'playlist-read-private',
  'playlist-read-collaborative',
].join(' ');

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(
  originHeader: string | undefined,
  hostHeader?: string | string[],
  forwardedProto?: string | string[],
): boolean {
  if (!originHeader || typeof originHeader !== 'string') return false;
  if (originHeader === getExpectedOrigin()) return true;

  const rawHost = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  const host = typeof rawHost === 'string' ? rawHost.split(',')[0].trim() : '';
  if (!host || !/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(host)) return false;

  const rawProto = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
  const proto =
    typeof rawProto === 'string' && rawProto.split(',')[0].trim() === 'http' ? 'http' : 'https';

  return originHeader === `https://${host}` || originHeader === `${proto}://${host}`;
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

export function isSpotifyOAuthConfigured(): boolean {
  return Boolean(
    process.env['SPOTIFY_CLIENT_ID']?.trim() && process.env['SPOTIFY_CLIENT_SECRET']?.trim(),
  );
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function saveSpotifySession(
  sessionId: string,
  accessToken: string,
  refreshToken: string | null,
  expiresInSec: number,
): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.sessionExpiresAtMs <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  const safeExpiresIn = Math.max(60, Number.isFinite(expiresInSec) ? expiresInSec : 3600);
  sessions.set(sessionId, {
    accessToken,
    refreshToken,
    tokenExpiresAtMs: now + safeExpiresIn * 1000 - 30_000,
    sessionExpiresAtMs: now + SESSION_TTL_MS,
  });
}

export function getSpotifySession(sessionId: string | undefined): SpotifySessionEntry | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.sessionExpiresAtMs <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteSpotifySession(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export async function getValidSpotifyAccessToken(
  sessionId: string | undefined,
): Promise<string | null> {
  if (!sessionId) return null;
  const entry = getSpotifySession(sessionId);
  if (!entry) return null;

  if (Date.now() < entry.tokenExpiresAtMs) {
    return entry.accessToken;
  }

  if (!entry.refreshToken) {
    sessions.delete(sessionId);
    return null;
  }

  const clientId = process.env['SPOTIFY_CLIENT_ID']?.trim();
  const clientSecret = process.env['SPOTIFY_CLIENT_SECRET']?.trim();
  if (!clientId || !clientSecret) return null;

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
    const resp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: entry.refreshToken,
      }),
    });
    if (!resp.ok) {
      sessions.delete(sessionId);
      return null;
    }
    const data = (await resp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!data.access_token) {
      sessions.delete(sessionId);
      return null;
    }
    saveSpotifySession(
      sessionId,
      data.access_token,
      data.refresh_token || entry.refreshToken,
      data.expires_in ?? 3600,
    );
    return data.access_token;
  } catch {
    return null;
  }
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider: 'spotify' }
    : {
        type: 'OAUTH_AUTH_ERROR',
        provider: 'spotify',
        error: errorMessage || 'Connexion Spotify annulée ou refusée.',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Connexion Spotify réussie. Cette fenêtre va se fermer automatiquement.'
    : 'Connexion Spotify interrompue. Vous pouvez fermer cette fenêtre.';

  return `<!doctype html>
<html lang="fr">
  <head><meta charset="utf-8" /><title>Connexion Spotify</title></head>
  <body style="font-family:system-ui,sans-serif;background:#0b121e;color:#f8fafc;padding:24px;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
