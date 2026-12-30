import type { QuickCourseMode } from '../components/WelcomeOverlay';
import type { SailSizeId, SandType } from './types';

export type RaceRoomPhase = 'lobby' | 'countdown' | 'running' | 'finished';

export type MultiplayerTransportKind = 'ws' | 'p2p' | 'offline';

export interface MultiplayerProfile {
  name: string;
  hullColor: string;
  sailPrimaryColor: string;
  sailAccentColor: string;
  sailNumber: string;
  sailSizeId: SailSizeId;
}

export interface MultiplayerRoomSettings {
  spotId: string;
  courseMode: Exclude<QuickCourseMode, 'free'>;
  laps: number;
  windKts: number;
  windDirDeg: number;
  sandType: SandType;
  /** Seconds to wait for players before auto-starting the 5s grid countdown (0 = manual only) */
  waitDurationSec: number;
  /** Public rooms appear in the live club lobby list; private rooms are joined by code/link only */
  isPublic?: boolean;
}

export type RaceRoomEventKind =
  | 'joined'
  | 'left'
  | 'ready'
  | 'all_ready'
  | 'wait_started'
  | 'wait_extended'
  | 'manual_start'
  | 'waiting_more'
  | 'next_heat';

export interface RaceRoomEvent {
  id: number;
  kind: RaceRoomEventKind;
  actorName?: string;
  playerCount: number;
  atMs: number;
}

export interface RaceChatMessage {
  id: number;
  playerId: string;
  senderName: string;
  hullColor: string;
  text: string;
  atMs: number;
}

export const QUICK_CHAT_PRESETS = [
  'Prêt !',
  'Bonne manche !',
  'Beau départ !',
  'À la bouée !',
  'Bien joué !',
  'Encore une ?',
] as const;

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  spotId: string;
  courseMode: Exclude<QuickCourseMode, 'free'>;
  laps: number;
  windKts: number;
  phase: RaceRoomPhase;
  heatNumber: number;
  playerCount: number;
  maxPlayers: number;
  readyCount: number;
}

export interface RaceKinematicsPayload {
  x: number;
  z: number;
  vx: number;
  vz: number;
  headingRad: number;
  heelRad: number;
  boomAngleRad: number;
  steerRad: number;
  speedKmh: number;
  sheetTrim: number;
  luffing: boolean;
  currentLap: number;
  nextMarkIndex: number;
  progressScore: number;
}

export interface RacePlayerState extends MultiplayerProfile, RaceKinematicsPayload {
  id: string;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
  gridSlot: number;
  finished: boolean;
  finishTimeSec: number | null;
  /** Cumulative FISLY low-point series score across heats in this room (lower is better) */
  seriesPoints: number;
  racesCompleted: number;
  wins: number;
  lastHeatRank: number | null;
  lastUpdatedMs: number;
}

export interface RaceRoomSnapshot {
  code: string;
  phase: RaceRoomPhase;
  hostId: string;
  heatNumber: number;
  settings: MultiplayerRoomSettings;
  waitEndsAtMs: number | null;
  countdownEndsAtMs: number | null;
  raceStartedAtMs: number | null;
  lastEvent: RaceRoomEvent | null;
  chatMessages: RaceChatMessage[];
  players: RacePlayerState[];
  serverTimeMs: number;
}

export type ClientToServerMessage =
  | {
      type: 'room:create';
      requestedCode?: string;
      profile: MultiplayerProfile;
      settings: MultiplayerRoomSettings;
    }
  | {
      type: 'room:join';
      code: string;
      profile: MultiplayerProfile;
    }
  | {
      type: 'room:rejoin';
      code: string;
      playerId: string;
      reconnectToken?: string;
      profile: MultiplayerProfile;
    }
  | {
      type: 'room:update_settings';
      settings: Partial<MultiplayerRoomSettings>;
    }
  | {
      type: 'room:set_wait';
      /** Seconds from now until auto-launch, or null / 0 to switch to manual start */
      waitSec: number | null;
    }
  | {
      type: 'room:start_race';
      countdownSec?: number;
      /** Required when intentionally interrupting an active countdown/running heat */
      force?: boolean;
    }
  | {
      type: 'room:return_lobby';
    }
  | {
      type: 'player:ready';
      ready: boolean;
    }
  | {
      type: 'room:chat';
      text: string;
    }
  | {
      type: 'player:profile';
      profile: MultiplayerProfile;
    }
  | {
      type: 'player:state';
      state: RaceKinematicsPayload;
    }
  | {
      type: 'player:finish';
      finishTimeSec: number;
    }
  | {
      type: 'room:leave';
    }
  | {
      type: 'ping';
      clientSentMs?: number;
    };

export type ServerToClientMessage =
  | {
      type: 'room:joined';
      playerId: string;
      reconnectToken?: string;
      snapshot: RaceRoomSnapshot;
    }
  | {
      type: 'room:snapshot';
      snapshot: RaceRoomSnapshot;
    }
  | {
      type: 'room:chat';
      message: RaceChatMessage;
    }
  | {
      type: 'player:delta';
      playerId: string;
      state: RaceKinematicsPayload;
      sentAtMs: number;
    }
  | {
      type: 'room:error';
      message: string;
    }
  | {
      type: 'pong';
      serverTimeMs: number;
      clientSentMs?: number;
    };

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 4): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return out;
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function sanitizePilotName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 18);
  return cleaned || 'Pilote CVBM';
}

export function sanitizeChatText(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 80);
}

export function sortRaceStandings(players: RacePlayerState[]): RacePlayerState[] {
  return [...players].sort((a, b) => {
    if (a.finished && b.finished) {
      return (a.finishTimeSec ?? 99999) - (b.finishTimeSec ?? 99999);
    }
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (b.progressScore !== a.progressScore) return b.progressScore - a.progressScore;
    return a.gridSlot - b.gridSlot;
  });
}

/** FISLY low-point series standings across heats (1st = 1pt, 2nd = 2pts, fewer points wins) */
export function sortSeriesStandings(players: RacePlayerState[]): RacePlayerState[] {
  return [...players].sort((a, b) => {
    const aHas = a.racesCompleted > 0;
    const bHas = b.racesCompleted > 0;
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (aHas && bHas) {
      // Compare average points per heat if a latecomer joined mid-series, or raw points if same heats
      if (a.racesCompleted === b.racesCompleted && a.seriesPoints !== b.seriesPoints) {
        return a.seriesPoints - b.seriesPoints;
      }
      if (a.seriesPoints !== b.seriesPoints) {
        return a.seriesPoints - b.seriesPoints;
      }
      if (b.wins !== a.wins) return b.wins - a.wins;
    }
    return a.gridSlot - b.gridSlot;
  });
}

export const GRID_COLUMNS_PER_ROW = 6;
export const GRID_LATERAL_SPACING_M = 4.2;
export const GRID_ROW_START_OFFSET_M = 5.2;
export const GRID_ROW_SPACING_M = 6.8;

/** Center-out pole ordering across 6 lanes: [-2.1, +2.1, -6.3, +6.3, -10.5, +10.5] */
const GRID_LANE_ORDER = [2, 3, 1, 4, 0, 5] as const;

export function getGridSlotLocalCoords(gridSlot: number): {
  lateralM: number;
  backM: number;
  row: number;
  lane: number;
} {
  const safeSlot = Math.max(0, Math.floor(gridSlot));
  const row = Math.floor(safeSlot / GRID_COLUMNS_PER_ROW);
  const posInRow = safeSlot % GRID_COLUMNS_PER_ROW;
  const lane = GRID_LANE_ORDER[posInRow] ?? posInRow;
  const lateralM = (lane - (GRID_COLUMNS_PER_ROW - 1) / 2) * GRID_LATERAL_SPACING_M;
  const backM = GRID_ROW_START_OFFSET_M + row * GRID_ROW_SPACING_M;
  return { lateralM, backM, row, lane };
}

export function getMultiplayerGridOrigin(
  courseMode: Exclude<QuickCourseMode, 'free'>,
): { startX: number; startZ: number; nextX: number; nextZ: number } {
  switch (courseMode) {
    case 'test_2':
      return { startX: 6, startZ: 65, nextX: 10, nextZ: -65 };
    case 'test_3':
      return { startX: 10, startZ: 62, nextX: 34, nextZ: -58 };
    case 'triangle':
      return { startX: 18, startZ: 90, nextX: 46, nextZ: -120 };
    case 'isrr_banane':
      return { startX: -6, startZ: 110, nextX: 6, nextZ: -145 };
    case 'isrr_trapeze':
      return { startX: 18, startZ: 112, nextX: 24, nextZ: -135 };
    case 'banane':
    default:
      return { startX: 0, startZ: 95, nextX: 6, nextZ: -135 };
  }
}

export function computeGridStartPose(
  startX: number,
  startZ: number,
  nextX: number,
  nextZ: number,
  gridSlot: number,
): { x: number; z: number; headingRad: number } {
  const dx = nextX - startX;
  const dz = nextZ - startZ;
  const len = Math.hypot(dx, dz) || 1;
  const fwdX = dx / len;
  const fwdZ = dz / len;
  // Right vector perpendicular to forward (fwd = (sin(h), -cos(h)), right = (cos(h), sin(h)))
  const rightX = -fwdZ;
  const rightZ = fwdX;
  const headingRad = Math.atan2(fwdX, -fwdZ);

  const { lateralM, backM } = getGridSlotLocalCoords(gridSlot);

  return {
    x: startX - fwdX * backM + rightX * lateralM,
    z: startZ - fwdZ * backM + rightZ * lateralM,
    headingRad,
  };
}
