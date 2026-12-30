import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  NOVICE_APPARENT_WIND_STAGES,
  NOVICE_BEACH_HAZARDS_STAGES,
  NOVICE_CLEAN_START_STAGES,
  NOVICE_DEMO_STEPS,
  NOVICE_GUST_STAGES,
  NOVICE_PARKING_STAGES,
  NOVICE_PRACTICE_STAGES,
  NOVICE_RIGHT_OF_WAY_STAGES,
  NOVICE_SMOOTH_GYBE_STAGES,
  NOVICE_TWO_WHEELS_STAGES,
  NOVICE_UPWIND_TACK_STAGES,
} from './noviceDemo';

export const VOICE_CLIP_KEYS = [
  'demo_0',
  'demo_1',
  'demo_2',
  'demo_3',
  'demo_4',
  'demo_5',
  'demo_6',
  'clean_start',
  'first_lap',
  'gust_reflex',
  'parking_garage',
  'upwind_tack',
  'smooth_gybe',
  'apparent_wind',
  'two_wheels',
  'wind_lab',
  'right_of_way',
  'beach_hazards',
  'final_course',
] as const;

export type VoiceClipKey = (typeof VOICE_CLIP_KEYS)[number];

export interface VoiceClipDescriptor {
  key: VoiceClipKey;
  group: 'demo' | 'atelier';
  title: string;
  suggestedScript: string;
}

export interface VoiceClipRecord {
  clipKey: VoiceClipKey;
  audioDataUrl: string;
  durationSec: number;
  recordedByName: string;
  updatedAtMs: number;
}

export const MAX_VOICE_CLIP_DATAURL_LEN = 250_000;
export const MAX_VOICE_CLIP_DURATION_SEC = 25;

export const VOICE_CLIP_CATALOG: VoiceClipDescriptor[] = [
  ...NOVICE_DEMO_STEPS.slice(0, 7).map((step, idx) => ({
    key: `demo_${idx}` as VoiceClipKey,
    group: 'demo' as const,
    title: `Démo · Étape ${idx + 1} — ${step.title}`,
    suggestedScript: step.voiceText,
  })),
  {
    key: 'clean_start',
    group: 'atelier',
    title: 'Atelier 2 · Démarrage propre (départ face au vent)',
    suggestedScript: NOVICE_CLEAN_START_STAGES.release_and_bear_away.voiceHint,
  },
  {
    key: 'first_lap',
    group: 'atelier',
    title: 'Atelier 3 · Premier aller-retour guidé',
    suggestedScript: NOVICE_PRACTICE_STAGES.start_open.voiceHint,
  },
  {
    key: 'gust_reflex',
    group: 'atelier',
    title: 'Atelier 4 · Réflexe rafale (choquer)',
    suggestedScript: NOVICE_GUST_STAGES.build_speed.voiceHint,
  },
  {
    key: 'parking_garage',
    group: 'atelier',
    title: 'Atelier 5 · Arrêt sécurité face au vent',
    suggestedScript: NOVICE_PARKING_STAGES.approach.voiceHint,
  },
  {
    key: 'upwind_tack',
    group: 'atelier',
    title: 'Atelier 6 · Remontée au près & virements',
    suggestedScript: NOVICE_UPWIND_TACK_STAGES.first_board.voiceHint,
  },
  {
    key: 'smooth_gybe',
    group: 'atelier',
    title: 'Atelier 7 · Empannage doux (bouée sous le vent)',
    suggestedScript: NOVICE_SMOOTH_GYBE_STAGES.approach_broad.voiceHint,
  },
  {
    key: 'apparent_wind',
    group: 'atelier',
    title: 'Atelier 8 · Vent apparent & réglage d’écoute',
    suggestedScript: NOVICE_APPARENT_WIND_STAGES.trim_green.voiceHint,
  },
  {
    key: 'two_wheels',
    group: 'atelier',
    title: 'Atelier 9 · Équilibre 2 roues',
    suggestedScript: NOVICE_TWO_WHEELS_STAGES.build_lift.voiceHint,
  },
  {
    key: 'wind_lab',
    group: 'atelier',
    title: 'Atelier 10 · Labo des allures & vecteurs vent',
    suggestedScript:
      'Observe le vent en direct : les lignes bleues montrent le vent réel, et la flèche orange devant le char montre le vent apparent que ressent ta voile.',
  },
  {
    key: 'right_of_way',
    group: 'atelier',
    title: 'Atelier 11 · Priorités & croisements',
    suggestedScript: NOVICE_RIGHT_OF_WAY_STAGES.navigate_traffic.voiceHint,
  },
  {
    key: 'beach_hazards',
    group: 'atelier',
    title: 'Atelier 12 · Lecture de plage (bâches & sable mou)',
    suggestedScript: NOVICE_BEACH_HAZARDS_STAGES.slalom_clean.voiceHint,
  },
  {
    key: 'final_course',
    group: 'atelier',
    title: 'Atelier 13 · Test final 3 bouées',
    suggestedScript:
      'Test final ! Enchaîne deux tours propres autour des trois bouées en gardant le contrôle dans les rafales.',
  },
];

const VALID_CLIP_KEYS = new Set<string>(VOICE_CLIP_KEYS);
const DATA_URL_AUDIO_REGEX =
  /^data:audio\/(webm|mp4|mpeg|ogg|wav|x-m4a)(;[a-zA-Z0-9.=_-]+)?;base64,[A-Za-z0-9+/=]+$/;

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    const s = Number((val as { seconds: unknown }).seconds);
    if (Number.isFinite(s)) return s * 1000;
  }
  return Date.now();
}

export function pickSupportedAudioRecorderMime(): string | undefined {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // continue
    }
  }
  return undefined;
}

export function blobToAudioDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      // Normalize codec parameter quotes/spaces that some browsers emit (e.g. `codecs="opus"` -> `codecs=opus`)
      const cleaned = raw.replace(/;codecs="([^"]+)"/i, ';codecs=$1').replace(/\s+/g, '');
      if (!DATA_URL_AUDIO_REGEX.test(cleaned)) {
        reject(new Error('Format audio non pris en charge (WebM, MP4/M4A, MP3, OGG ou WAV).'));
        return;
      }
      if (cleaned.length > MAX_VOICE_CLIP_DATAURL_LEN) {
        reject(
          new Error(
            'Enregistrement trop volumineux (> 185 Ko). Essaie un message plus court (10 à 20 secondes).',
          ),
        );
        return;
      }
      resolve(cleaned);
    };
    reader.onerror = () => reject(new Error('Impossible de lire le fichier audio.'));
    reader.readAsDataURL(blob);
  });
}

const VOICE_CLIPS_CACHE_KEY = 'cvbm_voice_clips_cache_v1';
const VOICE_CLIPS_CACHE_TTL_MS = 30 * 60 * 1000;
let memoryVoiceClipsCache: { fetchedAt: number; clips: Record<string, VoiceClipRecord> } | null = null;

function readCachedVoiceClips(): Record<string, VoiceClipRecord> | null {
  const now = Date.now();
  if (memoryVoiceClipsCache && now - memoryVoiceClipsCache.fetchedAt < VOICE_CLIPS_CACHE_TTL_MS) {
    return memoryVoiceClipsCache.clips;
  }
  try {
    const raw = window.sessionStorage.getItem(VOICE_CLIPS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { fetchedAt?: number; clips?: Record<string, VoiceClipRecord> };
    if (
      typeof parsed.fetchedAt === 'number' &&
      now - parsed.fetchedAt < VOICE_CLIPS_CACHE_TTL_MS &&
      parsed.clips &&
      typeof parsed.clips === 'object'
    ) {
      memoryVoiceClipsCache = { fetchedAt: parsed.fetchedAt, clips: parsed.clips };
      return parsed.clips;
    }
  } catch {
    // ignore storage access/quota errors
  }
  return null;
}

function writeCachedVoiceClips(clips: Record<string, VoiceClipRecord>): void {
  const payload = { fetchedAt: Date.now(), clips };
  memoryVoiceClipsCache = payload;
  try {
    window.sessionStorage.setItem(VOICE_CLIPS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // sessionStorage may be full if many clips are recorded; keep in-memory cache
  }
}

export function invalidateVoiceClipsCache(): void {
  memoryVoiceClipsCache = null;
  try {
    window.sessionStorage.removeItem(VOICE_CLIPS_CACHE_KEY);
  } catch {
    // ignore
  }
}

export async function listVoiceClips(options?: { forceRefresh?: boolean }): Promise<Record<string, VoiceClipRecord>> {
  if (!options?.forceRefresh) {
    const cached = readCachedVoiceClips();
    if (cached) return { ...cached };
  }
  try {
    const q = query(collection(db, 'voice_clips'), limit(30));
    const snap = await getDocs(q);
    const out: Record<string, VoiceClipRecord> = {};
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const key = typeof d.clipKey === 'string' ? d.clipKey : docSnap.id;
      const audioDataUrl = typeof d.audioDataUrl === 'string' ? d.audioDataUrl : '';
      if (!VALID_CLIP_KEYS.has(key) || !audioDataUrl.startsWith('data:audio/')) return;
      out[key] = {
        clipKey: key as VoiceClipKey,
        audioDataUrl,
        durationSec:
          typeof d.durationSec === 'number' && Number.isFinite(d.durationSec)
            ? d.durationSec
            : 5,
        recordedByName:
          typeof d.recordedByName === 'string' && d.recordedByName.trim()
            ? d.recordedByName.trim()
            : 'Moniteur',
        updatedAtMs: toMillis(d.updatedAt),
      };
    });
    writeCachedVoiceClips(out);
    return out;
  } catch {
    return {};
  }
}

export async function saveVoiceClip(params: {
  clipKey: VoiceClipKey;
  audioDataUrl: string;
  durationSec: number;
  recordedByName: string;
}): Promise<VoiceClipRecord> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Connexion moniteur requise pour publier un enregistrement vocal.');
  }
  const safeDuration = Math.max(0.5, Math.min(34, Math.round(params.durationSec * 10) / 10));
  const safeName = (params.recordedByName || 'Moniteur').trim().slice(0, 36) || 'Moniteur';
  const ref = doc(db, 'voice_clips', params.clipKey);
  try {
    await setDoc(ref, {
      clipKey: params.clipKey,
      audioDataUrl: params.audioDataUrl,
      durationSec: safeDuration,
      recordedByName: safeName,
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `voice_clips/${params.clipKey}`);
  }
  invalidateVoiceClipsCache();
  return {
    clipKey: params.clipKey,
    audioDataUrl: params.audioDataUrl,
    durationSec: safeDuration,
    recordedByName: safeName,
    updatedAtMs: Date.now(),
  };
}

export async function deleteVoiceClip(clipKey: VoiceClipKey): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Connexion moniteur requise pour supprimer un enregistrement vocal.');
  }
  const ref = doc(db, 'voice_clips', clipKey);
  try {
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `voice_clips/${clipKey}`);
  }
  invalidateVoiceClipsCache();
}
