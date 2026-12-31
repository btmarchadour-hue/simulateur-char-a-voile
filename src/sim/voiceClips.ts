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
  // Prefer battle-tested WebM/Opus on Chromium/Firefox/Android (then convert to compact mono WAV for iOS)
  // because Chromium's MP4 MediaRecorder can emit unstable/corrupt fragments on some builds.
  // On Safari iOS/macOS, WebM/Opus is typically unsupported so it naturally selects native audio/mp4.
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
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

/**
 * Encodes a mono PCM Float32 array into a compact 8-bit unsigned WAV Blob (RIFF/WAVE)
 * resampled to `targetSampleRate` (typically 6–11 kHz for clear voice speech).
 * Plays natively on 100% of browsers including Safari on iPhone/iPad.
 */
export function encodeMonoWav8Bit(
  samples: Float32Array,
  sourceSampleRate: number,
  targetSampleRate: number,
): Blob {
  const safeSrcRate = Math.max(1000, sourceSampleRate);
  const safeDstRate = Math.max(6000, Math.min(safeSrcRate, Math.round(targetSampleRate)));
  const ratio = safeSrcRate / safeDstRate;
  const outLength = Math.max(1, Math.floor(samples.length / ratio));

  // Normalize gentle speech gain without clipping so outdoor voice clips remain crisp
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  const gain = peak > 0.02 ? Math.min(2.2, 0.92 / peak) : 1;

  const buffer = new ArrayBuffer(44 + outLength);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + outLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, safeDstRate, true);
  view.setUint32(28, safeDstRate, true); // byte rate = sampleRate * 1 channel * 1 byte
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // 8 bits per sample
  writeStr(36, 'data');
  view.setUint32(40, outLength, true);

  for (let i = 0; i < outLength; i++) {
    const startIdx = Math.floor(i * ratio);
    const endIdx = Math.min(samples.length, Math.max(startIdx + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = startIdx; j < endIdx; j++) {
      sum += samples[j];
    }
    const avg = (sum / (endIdx - startIdx)) * gain;
    const clamped = Math.max(-1, Math.min(1, avg));
    view.setUint8(44 + i, Math.max(0, Math.min(255, Math.round((clamped + 1) * 127.5))));
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function decodeAudioWithTimeout(
  ctx: AudioContext,
  arrayBuffer: ArrayBuffer,
  timeoutMs = 3500,
): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('decode_timeout'));
    }, timeoutMs);

    const onOk = (decoded: AudioBuffer) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(decoded);
    };
    const onErr = (err: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(err instanceof Error ? err : new Error('decode_failed'));
    };

    try {
      const p = ctx.decodeAudioData(arrayBuffer, onOk, onErr);
      if (p && typeof p.then === 'function') {
        p.then(onOk, onErr);
      }
    } catch (err) {
      onErr(err);
    }
  });
}

/**
 * Converts WebM/OGG recordings (or oversized MP4/M4A clips > 180 KB) into a compact universal WAV
 * so iPhone/iPad Safari students can always hear clips recorded by Jérôme from Chrome/PC/Android,
 * while strictly guarding against decodeAudioData hangs with a 3.5s timeout.
 */
export async function convertBlobToUniversalAudioDataUrl(
  blob: Blob,
): Promise<{ dataUrl: string; universalIosReady: boolean }> {
  const mime = (blob.type || '').toLowerCase();
  const isAlreadyIosPlayable =
    mime.includes('audio/mp4') ||
    mime.includes('audio/x-m4a') ||
    mime.includes('audio/m4a') ||
    mime.includes('audio/mpeg') ||
    mime.includes('audio/wav');
  const needsTranscode = !isAlreadyIosPlayable || blob.size > 180_000;

  if (needsTranscode && typeof window !== 'undefined') {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioCtx();
        const rawBuf = await blob.arrayBuffer();
        const decoded = await decodeAudioWithTimeout(ctx, rawBuf.slice(0), 3500);
        // Mix down to mono
        const len = decoded.length;
        const mono = new Float32Array(len);
        const channels = Math.max(1, decoded.numberOfChannels);
        for (let ch = 0; ch < channels; ch++) {
          const data = decoded.getChannelData(ch);
          for (let i = 0; i < len; i++) {
            mono[i] += data[i] / channels;
          }
        }
        // Budget raw WAV bytes to <= 174 KB so base64 DataURL stays safely under MAX_VOICE_CLIP_DATAURL_LEN (250k)
        const durationSec = Math.max(0.5, decoded.duration);
        const maxRateForBudget = Math.floor(174_000 / durationSec);
        const targetRate = Math.max(6000, Math.min(11025, maxRateForBudget));
        const wavBlob = encodeMonoWav8Bit(mono, decoded.sampleRate, targetRate);
        const dataUrl = await blobToAudioDataUrl(wavBlob);
        return { dataUrl, universalIosReady: true };
      } catch {
        // Fallback cleanly to original blob if decodeAudioData times out or fails on a device
      } finally {
        if (ctx) {
          void ctx.close().catch(() => {
            // ignore
          });
        }
      }
    }
  }

  const dataUrl = await blobToAudioDataUrl(blob);
  return { dataUrl, universalIosReady: isAlreadyIosPlayable };
}

function canonicalizeAudioDataUrl(raw: string, fallbackMime = ''): string {
  const commaIdx = raw.indexOf(',');
  if (commaIdx < 0) return raw;
  const header = raw.slice(0, commaIdx).toLowerCase().replace(/\s+/g, '');
  const payload = raw.slice(commaIdx + 1).replace(/\s+/g, '');
  if (!header.includes(';base64')) return raw;

  const mimePart = header.replace(/^data:/, '').replace(/;base64$/, '');
  const baseMime = (mimePart.split(';')[0] || fallbackMime.split(';')[0] || '').toLowerCase();

  let canonicalMime = baseMime;
  if (baseMime === 'audio/x-wav' || baseMime === 'audio/wave') {
    canonicalMime = 'audio/wav';
  } else if (
    baseMime === 'audio/m4a' ||
    baseMime === 'audio/aac' ||
    baseMime === 'audio/mp4a-latm' ||
    baseMime === 'video/mp4'
  ) {
    canonicalMime = 'audio/mp4';
  } else if (baseMime === 'video/webm') {
    canonicalMime = 'audio/webm';
  } else if (baseMime === 'audio/mp3') {
    canonicalMime = 'audio/mpeg';
  }

  return `data:${canonicalMime};base64,${payload}`;
}

export function blobToAudioDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const cleaned = canonicalizeAudioDataUrl(raw, blob.type || '');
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

export function formatVoiceSaveError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('permission') || lower.includes('denied') || lower.includes('missing or insufficient')) {
    return 'Publication refusée : vérifie que tu es connecté avec un compte moniteur autorisé, puis réessaie.';
  }
  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return 'Impossible de publier hors-ligne. Vérifie ta connexion Internet puis réessaie.';
  }
  if (raw.startsWith('{') && raw.includes('"operationType"')) {
    return 'Impossible de publier cette voix sur le serveur. Vérifie ta connexion moniteur puis réessaie.';
  }
  return raw || 'Impossible de publier la voix. Réessaie dans un instant.';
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
