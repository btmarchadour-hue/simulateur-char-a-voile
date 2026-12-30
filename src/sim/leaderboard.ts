import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { QuickCourseMode } from '../components/WelcomeOverlay';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';

export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold';
export type LeaderboardMode = 'chrono' | 'daily' | 'speed30' | 'twowheel';

export interface ClubLeaderboardEntry {
  id: string;
  uid: string;
  pilotName: string;
  sailNumber: string;
  hullColor: string;
  categoryKey: string;
  mode: LeaderboardMode;
  courseId: QuickCourseMode;
  laps: number;
  timeSec: number;
  peakSpeedKmh: number;
  twoWheelSec: number;
  medal: MedalTier;
  spotId: string;
  windKts: number;
  dayKey: string;
}

export interface DailyChallengeSpec {
  dayKey: string;
  categoryKey: string;
  title: string;
  courseId: Exclude<QuickCourseMode, 'free'>;
  courseLabel: string;
  laps: number;
  goldSec: number;
  silverSec: number;
  bronzeSec: number;
}

export interface LocalClubRecords {
  bestSpeed30Kmh: number;
  bestTwoWheelSec: number;
  dailyBestByKey: Record<string, { timeSec: number; peakSpeedKmh: number; medal: MedalTier }>;
}

const LOCAL_CLUB_RECORDS_KEY = 'cvbm_club_fun_records_v1';

export function getTodayDayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCourseDisplayName(courseId: QuickCourseMode): string {
  switch (courseId) {
    case 'test_2':
      return 'Test 2 bouées';
    case 'test_3':
      return 'Test 3 bouées';
    case 'banane':
      return 'Grande Banane';
    case 'triangle':
      return 'Grand Triangle';
    case 'isrr_banane':
      return 'Banane ISRR';
    case 'isrr_trapeze':
      return 'Trapèze ISRR';
    default:
      return 'Plage libre';
  }
}

/**
 * Trackmania-style Gold / Silver / Bronze reference thresholds per course + laps.
 * Calibrated for Seagull Ludic 4.5m² in ~14-18 kts breeze so Bronze is accessible
 * for beginners and Gold rewards clean tacking/gybing & gust hunting.
 */
export function getCourseMedalTargets(
  courseId: QuickCourseMode,
  laps: number,
): { goldSec: number; silverSec: number; bronzeSec: number } {
  const safeLaps = Math.max(1, laps);
  let baseLapGold = 38;
  switch (courseId) {
    case 'test_2':
      baseLapGold = 30;
      break;
    case 'test_3':
      baseLapGold = 42;
      break;
    case 'banane':
      baseLapGold = 54;
      break;
    case 'triangle':
      baseLapGold = 68;
      break;
    case 'isrr_banane':
      baseLapGold = 58;
      break;
    case 'isrr_trapeze':
      baseLapGold = 72;
      break;
    default:
      baseLapGold = 45;
  }
  const goldSec = Math.round(baseLapGold * safeLaps);
  const silverSec = Math.round(goldSec * 1.24);
  const bronzeSec = Math.round(goldSec * 1.56);
  return { goldSec, silverSec, bronzeSec };
}

export function computeChronoMedal(
  courseId: QuickCourseMode,
  laps: number,
  timeSec: number,
): MedalTier {
  if (!Number.isFinite(timeSec) || timeSec <= 0) return 'none';
  const { goldSec, silverSec, bronzeSec } = getCourseMedalTargets(courseId, laps);
  if (timeSec <= goldSec) return 'gold';
  if (timeSec <= silverSec) return 'silver';
  if (timeSec <= bronzeSec) return 'bronze';
  return 'none';
}

export function computeSpeed30Medal(peakSpeedKmh: number): MedalTier {
  if (peakSpeedKmh >= 60) return 'gold';
  if (peakSpeedKmh >= 48) return 'silver';
  if (peakSpeedKmh >= 36) return 'bronze';
  return 'none';
}

export function computeTwoWheelMedal(twoWheelSec: number): MedalTier {
  if (twoWheelSec >= 10) return 'gold';
  if (twoWheelSec >= 5.5) return 'silver';
  if (twoWheelSec >= 2.5) return 'bronze';
  return 'none';
}

export function getMedalLabel(medal: MedalTier): string {
  switch (medal) {
    case 'gold':
      return 'Médaille d’Or';
    case 'silver':
      return 'Médaille d’Argent';
    case 'bronze':
      return 'Médaille de Bronze';
    default:
      return 'Classé';
  }
}

export function getDailyChallenge(dayKey = getTodayDayKey()): DailyChallengeSpec {
  // Deterministic daily rotation shared by every player worldwide
  let hash = 0;
  for (let i = 0; i < dayKey.length; i++) {
    hash = (hash * 31 + dayKey.charCodeAt(i)) >>> 0;
  }
  const presets: Array<{ courseId: Exclude<QuickCourseMode, 'free'>; laps: number }> = [
    { courseId: 'test_2', laps: 2 },
    { courseId: 'test_3', laps: 2 },
    { courseId: 'banane', laps: 2 },
    { courseId: 'triangle', laps: 1 },
    { courseId: 'test_3', laps: 1 },
    { courseId: 'test_2', laps: 3 },
  ];
  const pick = presets[hash % presets.length];
  const targets = getCourseMedalTargets(pick.courseId, pick.laps);
  const courseLabel = getCourseDisplayName(pick.courseId);
  return {
    dayKey,
    categoryKey: `daily_${dayKey}`,
    title: `Défi du Jour · ${courseLabel}`,
    courseId: pick.courseId,
    courseLabel,
    laps: pick.laps,
    ...targets,
  };
}

export function loadLocalClubRecords(): LocalClubRecords {
  try {
    const raw = window.localStorage.getItem(LOCAL_CLUB_RECORDS_KEY);
    if (!raw) return { bestSpeed30Kmh: 0, bestTwoWheelSec: 0, dailyBestByKey: {} };
    const parsed = JSON.parse(raw) as Partial<LocalClubRecords>;
    return {
      bestSpeed30Kmh: typeof parsed.bestSpeed30Kmh === 'number' ? parsed.bestSpeed30Kmh : 0,
      bestTwoWheelSec: typeof parsed.bestTwoWheelSec === 'number' ? parsed.bestTwoWheelSec : 0,
      dailyBestByKey:
        parsed.dailyBestByKey && typeof parsed.dailyBestByKey === 'object'
          ? parsed.dailyBestByKey
          : {},
    };
  } catch {
    return { bestSpeed30Kmh: 0, bestTwoWheelSec: 0, dailyBestByKey: {} };
  }
}

export function saveLocalClubRecords(records: LocalClubRecords): void {
  try {
    window.localStorage.setItem(LOCAL_CLUB_RECORDS_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

function sanitizePilotNickname(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, ' ').slice(0, 20);
  return clean || 'Pilote CVBM';
}

function sanitizeSailNum(raw: string): string {
  const clean = raw.trim().toUpperCase().slice(0, 10);
  return clean || 'CVBM 29';
}

function sanitizeHexColor(raw: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#1162c7';
}

function sanitizeCategoryKey(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return clean || 'test_2_2';
}

export function subscribeClubAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

/**
 * Completes a pending Google signInWithRedirect flow (used as fallback on mobile browsers
 * that block popups). Safe no-op when no redirect is pending.
 */
export async function completePendingGoogleRedirect(): Promise<User | null> {
  try {
    const res = await getRedirectResult(auth);
    return res?.user ?? null;
  } catch {
    return null;
  }
}

export async function signInClubWithGoogle(): Promise<User | null> {
  try {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    const isTopLevelWindow = (() => {
      try {
        return window.self === window.top;
      } catch {
        return false;
      }
    })();

    // On standalone mobile browsers (Safari/Chrome), if popup is blocked or unsupported,
    // automatically fall back to full-page redirect so sign-in still succeeds smoothly.
    if (
      isTopLevelWindow &&
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment')
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }

    throw err;
  }
}

export async function signOutClub(): Promise<void> {
  await signOut(auth);
}

/**
 * Fetches up to 50 public leaderboard entries for a given category.
 * Attempts server-side `orderBy` first so top scores are never dropped when a category
 * exceeds 50 pilots, and automatically falls back to an index-free bounded query if the
 * composite index is not provisioned yet.
 */
export async function fetchClubLeaderboard(
  categoryKey: string,
  mode: LeaderboardMode,
): Promise<ClubLeaderboardEntry[]> {
  const safeKey = sanitizeCategoryKey(categoryKey);
  const path = 'leaderboard_entries';
  const colRef = collection(db, path);
  const orderField =
    mode === 'speed30' ? 'peakSpeedKmh' : mode === 'twowheel' ? 'twoWheelSec' : 'timeSec';
  const orderDir: 'asc' | 'desc' = mode === 'speed30' || mode === 'twowheel' ? 'desc' : 'asc';

  try {
    let snap;
    try {
      const orderedQuery = query(
        colRef,
        where('isPublic', '==', true),
        where('categoryKey', '==', safeKey),
        orderBy(orderField, orderDir),
        limit(50),
      );
      snap = await getDocs(orderedQuery);
    } catch (orderedErr) {
      const code =
        typeof orderedErr === 'object' && orderedErr !== null && 'code' in orderedErr
          ? String((orderedErr as { code?: unknown }).code ?? '')
          : '';
      if (code === 'failed-precondition' || code === 'invalid-argument') {
        const fallbackQuery = query(
          colRef,
          where('isPublic', '==', true),
          where('categoryKey', '==', safeKey),
          limit(50),
        );
        snap = await getDocs(fallbackQuery);
      } else {
        throw orderedErr;
      }
    }

    const entries: ClubLeaderboardEntry[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      entries.push({
        id: docSnap.id,
        uid: String(d.uid ?? ''),
        pilotName: String(d.pilotName ?? 'Pilote'),
        sailNumber: String(d.sailNumber ?? '29'),
        hullColor: sanitizeHexColor(String(d.hullColor ?? '#1162c7')),
        categoryKey: String(d.categoryKey ?? safeKey),
        mode: (d.mode as LeaderboardMode) ?? mode,
        courseId: (d.courseId as QuickCourseMode) ?? 'test_2',
        laps: Number(d.laps ?? 0),
        timeSec: Number(d.timeSec ?? 0),
        peakSpeedKmh: Number(d.peakSpeedKmh ?? 0),
        twoWheelSec: Number(d.twoWheelSec ?? 0),
        medal: (d.medal as MedalTier) ?? 'none',
        spotId: String(d.spotId ?? 'lestrevet'),
        windKts: Number(d.windKts ?? 14),
        dayKey: String(d.dayKey ?? getTodayDayKey()),
      });
    });

    if (mode === 'speed30') {
      entries.sort((a, b) => b.peakSpeedKmh - a.peakSpeedKmh);
    } else if (mode === 'twowheel') {
      entries.sort((a, b) => b.twoWheelSec - a.twoWheelSec);
    } else {
      entries.sort((a, b) => (a.timeSec || 99999) - (b.timeSec || 99999));
    }

    return entries.slice(0, 25);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SubmitClubScoreInput {
  pilotName: string;
  sailNumber: string;
  hullColor: string;
  categoryKey: string;
  mode: LeaderboardMode;
  courseId: QuickCourseMode;
  laps: number;
  timeSec: number;
  peakSpeedKmh: number;
  twoWheelSec: number;
  medal: MedalTier;
  spotId: string;
  windKts: number;
  dayKey?: string;
}

const PENDING_PUBLISH_QUEUE_KEY = 'cvbm_pending_club_publish_v1';

export function loadPendingClubScores(): SubmitClubScoreInput[] {
  try {
    const raw = window.localStorage.getItem(PENDING_PUBLISH_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SubmitClubScoreInput[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function queuePendingClubScore(input: SubmitClubScoreInput): void {
  try {
    const current = loadPendingClubScores();
    const filtered = current.filter((item) => item.categoryKey !== input.categoryKey);
    filtered.push(input);
    window.localStorage.setItem(PENDING_PUBLISH_QUEUE_KEY, JSON.stringify(filtered.slice(-12)));
  } catch {
    // ignore storage quota errors
  }
}

export function clearPendingClubScores(): void {
  try {
    window.localStorage.removeItem(PENDING_PUBLISH_QUEUE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Publishes or updates the signed-in pilot's personal best for a category.
 * Only overwrites an existing Firestore record if the new run strictly improves it.
 */
export async function submitClubScore(
  input: SubmitClubScoreInput,
): Promise<{ saved: boolean; improved: boolean; rank: number | null; total: number }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    queuePendingClubScore(input);
    return { saved: false, improved: false, rank: null, total: 0 };
  }

  const safeCategory = sanitizeCategoryKey(input.categoryKey);
  const entryId = `${user.uid}_${safeCategory}`;
  const docPath = `leaderboard_entries/${entryId}`;
  const ref = doc(db, 'leaderboard_entries', entryId);

  const rawTimeSec = Math.max(0, Math.min(3600, Number(input.timeSec.toFixed(2))));
  if ((input.mode === 'chrono' || input.mode === 'daily') && rawTimeSec < 5) {
    return { saved: false, improved: false, rank: null, total: 0 };
  }

  const sanitized = {
    uid: user.uid,
    pilotName: sanitizePilotNickname(input.pilotName || user.displayName || 'Pilote CVBM'),
    sailNumber: sanitizeSailNum(input.sailNumber),
    hullColor: sanitizeHexColor(input.hullColor),
    categoryKey: safeCategory,
    mode: input.mode,
    courseId: input.courseId,
    laps: Math.max(0, Math.min(10, Math.round(input.laps))),
    timeSec: rawTimeSec,
    peakSpeedKmh: Math.max(0, Math.min(140, Number(input.peakSpeedKmh.toFixed(1)))),
    twoWheelSec: Math.max(0, Math.min(600, Number(input.twoWheelSec.toFixed(2)))),
    medal: input.medal,
    spotId: input.spotId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'lestrevet',
    windKts: Math.max(0, Math.min(60, Math.round(input.windKts))),
    dayKey: input.dayKey && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.dayKey)
      ? input.dayKey
      : getTodayDayKey(),
    isPublic: true,
  };

  try {
    let improved = false;
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      improved = true;
    } else {
      const prev = existingSnap.data();
      let isBetter = false;
      if (input.mode === 'speed30') {
        isBetter = sanitized.peakSpeedKmh > Number(prev.peakSpeedKmh ?? 0);
      } else if (input.mode === 'twowheel') {
        isBetter = sanitized.twoWheelSec > Number(prev.twoWheelSec ?? 0);
      } else {
        const prevTime = Number(prev.timeSec ?? 99999);
        isBetter = sanitized.timeSec > 0 && (prevTime <= 0 || sanitized.timeSec < prevTime);
      }

      if (isBetter) {
        await updateDoc(ref, {
          pilotName: sanitized.pilotName,
          sailNumber: sanitized.sailNumber,
          hullColor: sanitized.hullColor,
          courseId: sanitized.courseId,
          laps: sanitized.laps,
          timeSec: sanitized.timeSec,
          peakSpeedKmh: sanitized.peakSpeedKmh,
          twoWheelSec: sanitized.twoWheelSec,
          medal: sanitized.medal,
          spotId: sanitized.spotId,
          windKts: sanitized.windKts,
          dayKey: sanitized.dayKey,
          updatedAt: serverTimestamp(),
        });
        improved = true;
      }
    }

    // Fetch live rank in this category so pilot immediately sees their club standing!
    let rank: number | null = null;
    let total = 0;
    try {
      const board = await fetchClubLeaderboard(safeCategory, input.mode);
      total = board.length;
      const idx = board.findIndex((e) => e.uid === user.uid);
      if (idx >= 0) rank = idx + 1;
    } catch {
      // Non-blocking rank lookup
    }

    return { saved: true, improved, rank, total };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

let flushingPendingPromise: Promise<{
  publishedCount: number;
  lastRank: number | null;
  lastTotal: number;
}> | null = null;

export async function flushPendingClubScores(
  pilotNameOverride?: string,
): Promise<{ publishedCount: number; lastRank: number | null; lastTotal: number }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { publishedCount: 0, lastRank: null, lastTotal: 0 };
  }
  const queue = loadPendingClubScores();
  if (queue.length === 0) {
    return { publishedCount: 0, lastRank: null, lastTotal: 0 };
  }

  if (flushingPendingPromise) {
    return flushingPendingPromise;
  }

  flushingPendingPromise = (async () => {
    let publishedCount = 0;
    let lastRank: number | null = null;
    let lastTotal = 0;
    for (const item of queue) {
      const res = await submitClubScore({
        ...item,
        pilotName: pilotNameOverride || item.pilotName,
      });
      if (res.saved) {
        publishedCount += 1;
        lastRank = res.rank;
        lastTotal = res.total;
      }
    }
    if (publishedCount === queue.length) {
      clearPendingClubScores();
    }
    return { publishedCount, lastRank, lastTotal };
  })().finally(() => {
    flushingPendingPromise = null;
  });

  return flushingPendingPromise;
}
