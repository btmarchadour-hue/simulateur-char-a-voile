import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import {
  type ClientToServerMessage,
  type MultiplayerProfile,
  type MultiplayerRoomSettings,
  type MultiplayerTransportKind,
  type RaceKinematicsPayload,
  type RacePlayerState,
  type RaceRoomSnapshot,
  type ServerToClientMessage,
  generateRoomCode,
  sanitizePilotName,
  sanitizeRoomCode,
} from './multiplayerTypes';

export interface MultiplayerClientCallbacks {
  onSnapshot: (snapshot: RaceRoomSnapshot | null, localPlayerId: string | null) => void;
  onRemoteDelta: (playerId: string, state: RaceKinematicsPayload, sentAtMs: number) => void;
  onStatusChange: (status: {
    connected: boolean;
    connecting: boolean;
    transport: MultiplayerTransportKind;
    error: string | null;
  }) => void;
}

const PEER_PREFIX = 'cvbm-race-29-';
const MAX_PLAYERS = 12;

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
  private lastStateSentMs = 0;
  private serverClockOffsetMs = 0;

  constructor(callbacks: MultiplayerClientCallbacks) {
    this.callbacks = callbacks;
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

  private emitStatus(connected: boolean, connecting: boolean, error: string | null = null): void {
    this.callbacks.onStatusChange({
      connected,
      connecting,
      transport: this.transport,
      error,
    });
  }

  private async hasLocalRaceServer(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (window.location.hostname.endsWith('github.io')) return false;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1400);
    try {
      const res = await fetch('/api/race-health', { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) return false;
      const json = (await res.json()) as { ok?: boolean };
      return Boolean(json.ok);
    } catch {
      window.clearTimeout(timer);
      return false;
    }
  }

  private cleanupTransports(): void {
    if (this.hostCountdownTimer) {
      clearTimeout(this.hostCountdownTimer);
      this.hostCountdownTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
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
    this.localPlayerId = null;
    this.snapshot = null;
    this.transport = 'offline';
  }

  private handleServerMessage(msg: ServerToClientMessage): void {
    if (msg.type === 'room:joined') {
      this.localPlayerId = msg.playerId;
      this.serverClockOffsetMs = msg.snapshot.serverTimeMs - Date.now();
      this.snapshot = msg.snapshot;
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
      this.emitStatus(false, false, msg.message);
    }
  }

  private sendWs(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private connectWebSocketAndSend(firstMessage: ClientToServerMessage): Promise<void> {
    return new Promise((resolve, reject) => {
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
      }, 4500);

      ws.onopen = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
        }
        ws.send(JSON.stringify(firstMessage));
        resolve();
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as ServerToClientMessage;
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
          this.snapshot = null;
          this.localPlayerId = null;
          this.transport = 'offline';
          this.emitStatus(false, false, null);
          this.callbacks.onSnapshot(null, null);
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
  ): RacePlayerState {
    return {
      id,
      name: sanitizePilotName(profile.name),
      hullColor: profile.hullColor || '#1162c7',
      sailPrimaryColor: profile.sailPrimaryColor || '#1162c7',
      sailAccentColor: profile.sailAccentColor || '#f8fafc',
      sailNumber: (profile.sailNumber || '29').slice(0, 6),
      sailSizeId: profile.sailSizeId || '4.5',
      isHost,
      gridSlot,
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      headingRad: 0,
      heelRad: 0,
      boomAngleRad: 0,
      steerRad: 0,
      speedKmh: 0,
      sheetTrim: 0.5,
      luffing: false,
      currentLap: 1,
      nextMarkIndex: 1,
      progressScore: 0,
      finished: false,
      finishTimeSec: null,
      lastUpdatedMs: Date.now(),
    };
  }

  private p2pHostBroadcastSnapshot(): void {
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
    for (const conn of this.hostConnections.values()) {
      if (conn.open) conn.send(msg);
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
        conn.send({
          type: 'room:error',
          message: 'Ce salon de course est complet (12 chars maximum).',
        } satisfies ServerToClientMessage);
        return;
      }
      const existing = this.snapshot.players.find((p) => p.id === senderId);
      if (!existing) {
        this.snapshot.players.push(
          this.makeDefaultPlayer(senderId, msg.profile, false, this.snapshot.players.length),
        );
      }
      this.snapshot.serverTimeMs = Date.now();
      conn.send({
        type: 'room:joined',
        playerId: senderId,
        snapshot: this.snapshot,
      } satisfies ServerToClientMessage);
      this.p2pHostBroadcastSnapshot();
      return;
    }

    const player = this.snapshot.players.find((p) => p.id === senderId);
    if (!player) return;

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
      // Relay to all other guests
      for (const [otherId, otherConn] of this.hostConnections.entries()) {
        if (otherId !== senderId && otherConn.open) {
          otherConn.send(deltaMsg);
        }
      }
      // Deliver to host itself
      this.callbacks.onRemoteDelta(senderId, msg.state, now);
      return;
    }

    if (msg.type === 'player:finish') {
      if (this.snapshot.phase !== 'running' || player.finished) return;
      player.finished = true;
      player.finishTimeSec = msg.finishTimeSec;
      if (this.snapshot.players.every((p) => p.finished)) {
        this.snapshot.phase = 'finished';
      }
      this.p2pHostBroadcastSnapshot();
      return;
    }

    if (msg.type === 'room:leave') {
      this.hostConnections.delete(senderId);
      this.snapshot.players = this.snapshot.players.filter((p) => p.id !== senderId);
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
        peer = new PeerCtor(hostPeerId, { debug: 0 });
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
      }, 9000);

      peer.on('open', (id) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
        }
        this.localPlayerId = id;
        const hostPlayer = this.makeDefaultPlayer(id, profile, true, 0);
        this.snapshot = {
          code,
          phase: 'lobby',
          hostId: id,
          settings: { ...settings },
          countdownEndsAtMs: null,
          raceStartedAtMs: null,
          players: [hostPlayer],
          serverTimeMs: Date.now(),
        };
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
          this.hostConnections.delete(guestId);
          if (this.snapshot) {
            this.snapshot.players = this.snapshot.players.filter((p) => p.id !== guestId);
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

    return new Promise((resolve, reject) => {
      const code = sanitizeRoomCode(rawCode);
      if (code.length < 3) {
        reject(new Error('Entre un code de salon valide (ex. CVBM).'));
        return;
      }
      const hostPeerId = `${PEER_PREFIX}${code}`;

      this.transport = 'p2p';
      let peer: Peer;
      try {
        peer = new PeerCtor({ debug: 0 });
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
      }, 9000);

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
          const msg = `Salon "${code}" introuvable.`;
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
    this.cleanupTransports();
    this.emitStatus(false, true, null);

    const useWs = await this.hasLocalRaceServer();
    if (useWs) {
      try {
        await this.connectWebSocketAndSend({
          type: 'room:create',
          requestedCode,
          profile,
          settings,
        });
        return;
      } catch {
        this.cleanupTransports();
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

    this.cleanupTransports();
    this.emitStatus(false, true, null);

    const useWs = await this.hasLocalRaceServer();
    if (useWs) {
      try {
        await this.connectWebSocketAndSend({
          type: 'room:join',
          code: cleanCode,
          profile,
        });
        return;
      } catch {
        this.cleanupTransports();
      }
    }

    await this.joinP2PRoom(cleanCode, profile);
  }

  public updateSettings(settings: Partial<MultiplayerRoomSettings>): void {
    if (!this.snapshot || this.snapshot.hostId !== this.localPlayerId) return;

    if (this.transport === 'ws') {
      this.sendWs({ type: 'room:update_settings', settings });
      return;
    }
    if (this.transport === 'p2p') {
      this.snapshot.settings = { ...this.snapshot.settings, ...settings };
      this.p2pHostBroadcastSnapshot();
    }
  }

  public startRace(countdownSec = 5): void {
    if (!this.snapshot || this.snapshot.hostId !== this.localPlayerId) return;

    if (this.transport === 'ws') {
      this.sendWs({ type: 'room:start_race', countdownSec });
      return;
    }
    if (this.transport === 'p2p') {
      if (this.hostCountdownTimer) clearTimeout(this.hostCountdownTimer);
      const sec = Math.max(3, Math.min(8, Math.round(countdownSec)));
      this.snapshot.phase = 'countdown';
      this.snapshot.countdownEndsAtMs = Date.now() + sec * 1000;
      this.snapshot.raceStartedAtMs = null;
      for (const p of this.snapshot.players) {
        p.finished = false;
        p.finishTimeSec = null;
        p.currentLap = 1;
        p.nextMarkIndex = 1;
        p.progressScore = 0;
      }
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
      this.snapshot.phase = 'lobby';
      this.snapshot.countdownEndsAtMs = null;
      this.snapshot.raceStartedAtMs = null;
      for (const p of this.snapshot.players) {
        p.finished = false;
        p.finishTimeSec = null;
        p.progressScore = 0;
      }
      this.p2pHostBroadcastSnapshot();
    }
  }

  public updateProfile(profile: MultiplayerProfile): void {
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
      } else if (this.guestConnection?.open) {
        this.guestConnection.send({
          type: 'player:profile',
          profile,
        } satisfies ClientToServerMessage);
      }
    }
  }

  public sendLocalState(state: RaceKinematicsPayload): void {
    if (!this.snapshot || !this.localPlayerId) return;
    const now = performance.now();
    if (now - this.lastStateSentMs < 65) return; // ~15 Hz smooth network updates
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
          if (conn.open) conn.send(deltaMsg);
        }
      } else if (this.guestConnection?.open) {
        this.guestConnection.send({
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
          }
          this.p2pHostBroadcastSnapshot();
        }
      } else if (this.guestConnection?.open) {
        this.guestConnection.send({
          type: 'player:finish',
          finishTimeSec,
        } satisfies ClientToServerMessage);
      }
    }
  }

  public leaveRoom(): void {
    if (this.transport === 'ws') {
      this.sendWs({ type: 'room:leave' });
    } else if (this.transport === 'p2p' && this.guestConnection?.open) {
      this.guestConnection.send({ type: 'room:leave' } satisfies ClientToServerMessage);
    }
    this.cleanupTransports();
    this.emitStatus(false, false, null);
    this.callbacks.onSnapshot(null, null);
  }

  public dispose(): void {
    this.leaveRoom();
  }
}
