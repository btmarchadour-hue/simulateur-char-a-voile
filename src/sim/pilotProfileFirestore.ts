import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { SailSizeId, YachtClassId, YachtCustomization } from './types';

export interface CloudPilotProfile {
  pilotName: string;
  customization: YachtCustomization;
}

const VALID_SAIL_SIZES = new Set<SailSizeId>(['2.5', '3.5', '4.5', '6.0']);
const VALID_YACHT_CLASSES = new Set<YachtClassId>(['cvbm_ecole', 'cvbm_perf', 'cvbm_proto', 'cvbm_f50']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const THEME_ID_RE = /^[a-zA-Z0-9_-]{1,32}$/;

function sanitizeHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_COLOR_RE.test(val) ? val : fallback;
}

function sanitizePilotName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 20);
  return cleaned.length > 0 ? cleaned : 'Pilote CVBM';
}

function sanitizeSailNumber(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9 -]/g, '').trim().slice(0, 10);
  return cleaned.length > 0 ? cleaned : 'F-29';
}

/**
 * Fetches the signed-in user's saved yacht customization & pilot nickname from Firestore.
 */
export async function fetchCloudPilotProfile(): Promise<CloudPilotProfile | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  try {
    const snap = await getDoc(doc(db, 'pilot_profiles', user.uid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const yachtClassId: YachtClassId =
      typeof d.yachtClassId === 'string' && VALID_YACHT_CLASSES.has(d.yachtClassId as YachtClassId)
        ? (d.yachtClassId as YachtClassId)
        : 'cvbm_ecole';
    const sailSizeId: SailSizeId =
      typeof d.sailSizeId === 'string' && VALID_SAIL_SIZES.has(d.sailSizeId as SailSizeId)
        ? (d.sailSizeId as SailSizeId)
        : '4.5';
    const sailThemeId =
      typeof d.sailThemeId === 'string' && THEME_ID_RE.test(d.sailThemeId)
        ? d.sailThemeId
        : 'cvbm_orange';

    return {
      pilotName: typeof d.pilotName === 'string' ? sanitizePilotName(d.pilotName) : 'Pilote CVBM',
      customization: {
        yachtClassId,
        sailSizeId,
        hullColor: sanitizeHex(d.hullColor, '#ea580c'),
        sailThemeId,
        sailPrimaryColor: sanitizeHex(d.sailPrimaryColor, '#f97316'),
        sailAccentColor: sanitizeHex(d.sailAccentColor, '#fef3c7'),
        sailNumber: typeof d.sailNumber === 'string' ? sanitizeSailNumber(d.sailNumber) : 'F-29',
      },
    };
  } catch {
    return null;
  }
}

/**
 * Persists the signed-in user's Seagull Ludic customization & nickname to Firestore for cross-device sync.
 */
export async function saveCloudPilotProfile(params: {
  pilotName: string;
  customization: YachtCustomization;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const path = `pilot_profiles/${user.uid}`;
  const c = params.customization;
  const payload = {
    uid: user.uid,
    pilotName: sanitizePilotName(params.pilotName),
    yachtClassId: VALID_YACHT_CLASSES.has(c.yachtClassId) ? c.yachtClassId : 'cvbm_ecole',
    hullColor: sanitizeHex(c.hullColor, '#ea580c'),
    sailPrimaryColor: sanitizeHex(c.sailPrimaryColor, '#f97316'),
    sailAccentColor: sanitizeHex(c.sailAccentColor, '#fef3c7'),
    sailThemeId: THEME_ID_RE.test(c.sailThemeId) ? c.sailThemeId : 'cvbm_orange',
    sailNumber: sanitizeSailNumber(c.sailNumber),
    sailSizeId: VALID_SAIL_SIZES.has(c.sailSizeId) ? c.sailSizeId : '4.5',
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'pilot_profiles', user.uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
