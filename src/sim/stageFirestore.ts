import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ALL_SCHOOL_MODULE_IDS,
  createEmptyCompletedModules,
  DEFAULT_STANDARD_STAGE_MODULES,
  sanitizeSelectedModules,
  type SchoolModuleId,
} from './schoolCurriculum';
import {
  generateStageCode,
  isValidStageActivity,
  sanitizeStageCode,
  sanitizeStageLabel,
  STAGE_MODULE_IDS,
  type StageSessionSnapshot,
  type StageStudentActivity,
  type StageStudentRecord,
} from './stageTypes';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'btmarchadour@gmail.com';
export const BOOTSTRAPPED_ADMIN_ENTRIES = [
  { email: 'btmarchadour@gmail.com', label: 'Administrateur principal' },
  { email: 'charavoileduboutdumonde@gmail.com', label: 'Jérôme · CVBM' },
] as const;

export const BOOTSTRAPPED_ADMIN_EMAILS: readonly string[] = BOOTSTRAPPED_ADMIN_ENTRIES.map(
  (entry) => entry.email,
);

export function isBootstrappedAdminEmail(rawEmail: string): boolean {
  const normalized = normalizeEmailKey(rawEmail);
  return BOOTSTRAPPED_ADMIN_EMAILS.includes(normalized);
}

export interface ClubInstructorRecord {
  email: string;
  displayName: string;
  addedByUid: string;
  createdAtMs: number;
  isBootstrapped?: boolean;
}

export interface CloudStageSummary {
  code: string;
  ownerUid: string;
  clubName: string;
  groupName: string;
  instructorName: string;
  scheduledDate: string;
  selectedModules: SchoolModuleId[];
  includeQuiz: boolean;
  instructorNote: string;
  activeDirective: SchoolModuleId | null;
  isOpen: boolean;
  allowGuestTracking: boolean;
  studentCount?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

const GUEST_ID_STORAGE_KEY = 'cvbm_school_guest_uid_v1';
const GUEST_UID_RE = /^guest_[a-f0-9]{16,40}$/;

/**
 * Returns a persistent, cryptographically random device-scoped guest student ID
 * (`guest_<24 hex chars>`) for school-group tablets without Google accounts.
 */
export function getOrCreateGuestStudentId(): string {
  try {
    const existing = localStorage.getItem(GUEST_ID_STORAGE_KEY);
    if (existing && GUEST_UID_RE.test(existing)) return existing;
  } catch {
    // Ignore restricted storage
  }
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const id = `guest_${hex}`;
  try {
    localStorage.setItem(GUEST_ID_STORAGE_KEY, id);
  } catch {
    // Ignore restricted storage
  }
  return id;
}

const VALID_DIRECTIVES = new Set<string>(STAGE_MODULE_IDS);
const EMAIL_KEY_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export function normalizeEmailKey(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidInstructorEmail(raw: string): boolean {
  const email = normalizeEmailKey(raw);
  return email.length >= 5 && email.length <= 128 && EMAIL_KEY_REGEX.test(email);
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    const secs = Number((val as { seconds: unknown }).seconds);
    if (Number.isFinite(secs)) return secs * 1000;
  }
  return Date.now();
}

function parseDirective(raw: unknown): SchoolModuleId | null {
  if (typeof raw === 'string' && VALID_DIRECTIVES.has(raw)) {
    return raw as SchoolModuleId;
  }
  return null;
}

function parseStageSummary(code: string, data: Record<string, unknown>): CloudStageSummary {
  return {
    code: typeof data.code === 'string' ? data.code : code,
    ownerUid: typeof data.ownerUid === 'string' ? data.ownerUid : '',
    clubName: typeof data.clubName === 'string' ? data.clubName : 'CVBM · Plage de Lestrevet',
    groupName: typeof data.groupName === 'string' ? data.groupName : 'Séance École',
    instructorName: typeof data.instructorName === 'string' ? data.instructorName : 'Moniteur CVBM',
    scheduledDate: typeof data.scheduledDate === 'string' ? data.scheduledDate : '',
    selectedModules: Array.isArray(data.selectedModules)
      ? sanitizeSelectedModules(data.selectedModules)
      : [...DEFAULT_STANDARD_STAGE_MODULES],
    includeQuiz: typeof data.includeQuiz === 'boolean' ? data.includeQuiz : true,
    instructorNote: typeof data.instructorNote === 'string' ? data.instructorNote : '',
    activeDirective: parseDirective(data.activeDirective),
    isOpen: data.isOpen !== false,
    allowGuestTracking: data.allowGuestTracking === true,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function parseSubmissionRecord(id: string, data: Record<string, unknown>): StageStudentRecord {
  const bestQuizRaw = typeof data.bestQuizScore === 'number' ? Math.round(data.bestQuizScore) : -1;
  const bestCourseRaw =
    typeof data.bestFinalCourseSec === 'number' && Number.isFinite(data.bestFinalCourseSec)
      ? data.bestFinalCourseSec
      : 0;
  const updatedMs = toMillis(data.updatedAt);
  const recentlyActive = Date.now() - updatedMs < 4 * 60 * 1000;

  const completed = createEmptyCompletedModules();
  for (const modId of ALL_SCHOOL_MODULE_IDS) {
    completed[modId] = Boolean(data[`mod_${modId}`]);
  }

  return {
    id,
    name: typeof data.studentName === 'string' ? data.studentName : 'Élève',
    connected: recentlyActive,
    joinedAtMs: toMillis(data.createdAt),
    lastSeenMs: updatedMs,
    currentActivity: isValidStageActivity(data.currentActivity) ? data.currentActivity : 'intro',
    completedModules: completed,
    bestQuizScore: bestQuizRaw >= 0 && bestQuizRaw <= 6 ? bestQuizRaw : null,
    bestFinalCourseSec: bestCourseRaw >= 1 ? Math.round(bestCourseRaw * 10) / 10 : null,
    source: 'cloud',
    isGuest: GUEST_UID_RE.test(id),
  };
}

/**
 * Checks whether the currently signed-in Google user is an authorized CVBM Admin / Moniteur.
 */
export async function checkCurrentUserInstructorAccess(): Promise<{
  isInstructor: boolean;
  isBootstrappedAdmin: boolean;
  email: string;
}> {
  const user = auth.currentUser;
  const email = user?.email ? normalizeEmailKey(user.email) : '';
  if (!user || !email) {
    return { isInstructor: false, isBootstrappedAdmin: false, email: '' };
  }
  if (isBootstrappedAdminEmail(email)) {
    return { isInstructor: true, isBootstrappedAdmin: true, email };
  }
  try {
    const snap = await getDoc(doc(db, 'instructors', email));
    return {
      isInstructor: snap.exists(),
      isBootstrappedAdmin: false,
      email,
    };
  } catch {
    return { isInstructor: false, isBootstrappedAdmin: false, email };
  }
}

/**
 * Lists all authorized club instructors (only callable by an authorized instructor/admin).
 */
export async function listClubInstructors(): Promise<ClubInstructorRecord[]> {
  const path = 'instructors';
  try {
    const snap = await getDocs(query(collection(db, 'instructors'), limit(40)));
    const items: ClubInstructorRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      items.push({
        email: typeof d.email === 'string' ? d.email : docSnap.id,
        displayName: typeof d.displayName === 'string' ? d.displayName : 'Moniteur CVBM',
        addedByUid: typeof d.addedByUid === 'string' ? d.addedByUid : '',
        createdAtMs: toMillis(d.createdAt),
      });
    });
    items.sort((a, b) => a.email.localeCompare(b.email));
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Grants Admin / Moniteur access to a verified Google email address (e.g. Jérôme's Gmail).
 */
export async function addClubInstructor(params: {
  email: string;
  displayName: string;
}): Promise<ClubInstructorRecord> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Connexion Moniteur requise.');
  }
  const email = normalizeEmailKey(params.email);
  if (!isValidInstructorEmail(email)) {
    throw new Error('Adresse e-mail Google invalide.');
  }
  const displayName = sanitizeStageLabel(params.displayName, 'Moniteur CVBM', 36);
  const path = `instructors/${email}`;
  try {
    await setDoc(doc(db, 'instructors', email), {
      email,
      displayName,
      addedByUid: user.uid,
      createdAt: serverTimestamp(),
    });
    return {
      email,
      displayName,
      addedByUid: user.uid,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Revokes Admin / Moniteur access for an email address (bootstrapped admin cannot be removed).
 */
export async function removeClubInstructor(rawEmail: string): Promise<void> {
  const email = normalizeEmailKey(rawEmail);
  if (!email || isBootstrappedAdminEmail(email)) return;
  const path = `instructors/${email}`;
  try {
    await deleteDoc(doc(db, 'instructors', email));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Lists all persistent stages owned by the currently signed-in instructor (or all stages for bootstrapped admin).
 */
export async function listInstructorCloudStages(): Promise<CloudStageSummary[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = 'school_stages';
  const email = user.email ? normalizeEmailKey(user.email) : '';
  const isRoot = isBootstrappedAdminEmail(email);
  try {
    const q = isRoot
      ? query(collection(db, 'school_stages'), limit(40))
      : query(collection(db, 'school_stages'), where('ownerUid', '==', user.uid), limit(40));
    const snap = await getDocs(q);
    const items: CloudStageSummary[] = [];
    snap.forEach((docSnap) => {
      items.push(parseStageSummary(docSnap.id, docSnap.data() as Record<string, unknown>));
    });
    items.sort((a, b) => b.createdAtMs - a.createdAtMs);
    // Fetch student counts for the most recent 12 stages in parallel so Jérôme sees headcounts at a glance
    await Promise.all(
      items.slice(0, 12).map(async (stage) => {
        try {
          const subQuery = isRoot
            ? query(
                collection(db, 'school_stages', stage.code, 'submissions'),
                where('stageCode', '==', stage.code),
                limit(60),
              )
            : query(
                collection(db, 'school_stages', stage.code, 'submissions'),
                where('stageCode', '==', stage.code),
                where('stageOwnerUid', '==', user.uid),
                limit(60),
              );
          const subSnap = await getDocs(subQuery);
          stage.studentCount = subSnap.size;
        } catch {
          // Leave studentCount undefined if count read is unavailable
        }
      }),
    );
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Creates a permanent Firestore stage with a custom selection of ateliers, quiz toggle, and welcome note.
 */
export async function createInstructorCloudStage(params: {
  clubName: string;
  groupName: string;
  instructorName: string;
  scheduledDate?: string;
  selectedModules: SchoolModuleId[];
  includeQuiz: boolean;
  instructorNote?: string;
  allowGuestTracking?: boolean;
}): Promise<CloudStageSummary> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Connexion Google Moniteur requise pour programmer une séance.');
  }

  let code = generateStageCode(6);
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await getDoc(doc(db, 'school_stages', code));
    if (!existing.exists()) break;
    code = generateStageCode(6);
  }

  const clubName = sanitizeStageLabel(params.clubName, 'CVBM · Plage de Lestrevet', 52);
  const groupName = sanitizeStageLabel(params.groupName, 'Séance École', 42);
  const instructorName = sanitizeStageLabel(params.instructorName, 'Jérôme', 32);
  const scheduledDate = (params.scheduledDate ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
  const selectedModules = sanitizeSelectedModules(params.selectedModules);
  const includeQuiz = Boolean(params.includeQuiz);
  const instructorNote = (params.instructorNote ?? '').replace(/\s+/g, ' ').trim().slice(0, 180);
  const allowGuestTracking = Boolean(params.allowGuestTracking);

  const path = `school_stages/${code}`;
  try {
    await setDoc(doc(db, 'school_stages', code), {
      code,
      ownerUid: user.uid,
      clubName,
      groupName,
      instructorName,
      scheduledDate,
      selectedModules,
      includeQuiz,
      instructorNote,
      activeDirective: '',
      isOpen: true,
      allowGuestTracking,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      code,
      ownerUid: user.uid,
      clubName,
      groupName,
      instructorName,
      scheduledDate,
      selectedModules,
      includeQuiz,
      instructorNote,
      activeDirective: null,
      isOpen: true,
      allowGuestTracking,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Looks up a single open cloud stage by its 6-character code (works before login so students see the welcome card).
 */
export async function lookupCloudStage(rawCode: string): Promise<CloudStageSummary | null> {
  const code = sanitizeStageCode(rawCode);
  if (code.length < 4) return null;
  try {
    const snap = await getDoc(doc(db, 'school_stages', code));
    if (!snap.exists()) return null;
    const summary = parseStageSummary(snap.id, snap.data() as Record<string, unknown>);
    const curEmail = auth.currentUser?.email ? normalizeEmailKey(auth.currentUser.email) : '';
    return summary.isOpen ||
      summary.ownerUid === auth.currentUser?.uid ||
      isBootstrappedAdminEmail(curEmail)
      ? summary
      : null;
  } catch {
    return null;
  }
}

/**
 * Updates editable fields on a persistent cloud stage (program, note, live directive, open/closed).
 */
export async function updateCloudStageFields(
  rawCode: string,
  patch: {
    groupName?: string;
    scheduledDate?: string;
    selectedModules?: SchoolModuleId[];
    includeQuiz?: boolean;
    instructorNote?: string;
    activeDirective?: SchoolModuleId | null;
    isOpen?: boolean;
    allowGuestTracking?: boolean;
  },
): Promise<void> {
  const code = sanitizeStageCode(rawCode);
  const path = `school_stages/${code}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.groupName !== undefined) {
    payload.groupName = sanitizeStageLabel(patch.groupName, 'Séance École', 42);
  }
  if (patch.scheduledDate !== undefined) {
    payload.scheduledDate = patch.scheduledDate.replace(/\s+/g, ' ').trim().slice(0, 24);
  }
  if (patch.selectedModules !== undefined) {
    payload.selectedModules = sanitizeSelectedModules(patch.selectedModules);
  }
  if (patch.includeQuiz !== undefined) {
    payload.includeQuiz = Boolean(patch.includeQuiz);
  }
  if (patch.instructorNote !== undefined) {
    payload.instructorNote = patch.instructorNote.replace(/\s+/g, ' ').trim().slice(0, 180);
  }
  if (patch.activeDirective !== undefined) {
    payload.activeDirective = patch.activeDirective ?? '';
  }
  if (patch.isOpen !== undefined) {
    payload.isOpen = patch.isOpen;
  }
  if (patch.allowGuestTracking !== undefined) {
    payload.allowGuestTracking = Boolean(patch.allowGuestTracking);
  }
  try {
    await updateDoc(doc(db, 'school_stages', code), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Deletes a cloud stage owned by the instructor along with its student submissions subcollection.
 */
export async function deleteCloudStage(rawCode: string): Promise<void> {
  const code = sanitizeStageCode(rawCode);
  const path = `school_stages/${code}`;
  const user = auth.currentUser;
  const email = user?.email ? normalizeEmailKey(user.email) : '';
  const isRoot = isBootstrappedAdminEmail(email);
  try {
    if (user) {
      const subQuery = isRoot
        ? query(
            collection(db, 'school_stages', code, 'submissions'),
            where('stageCode', '==', code),
            limit(60),
          )
        : query(
            collection(db, 'school_stages', code, 'submissions'),
            where('stageCode', '==', code),
            where('stageOwnerUid', '==', user.uid),
            limit(60),
          );
      try {
        const subSnap = await getDocs(subQuery);
        await Promise.all(subSnap.docs.map((d) => deleteDoc(d.ref)));
      } catch {
        // Proceed with parent deletion even if subcollection is empty or already removed
      }
    }
    await deleteDoc(doc(db, 'school_stages', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Removes a single student submission from a cloud stage owned by the instructor.
 */
export async function removeCloudStageStudent(
  rawCode: string,
  studentUid: string,
): Promise<void> {
  const code = sanitizeStageCode(rawCode);
  const path = `school_stages/${code}/submissions/${studentUid}`;
  try {
    await deleteDoc(doc(db, 'school_stages', code, 'submissions', studentUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Subscribes the instructor to live Firestore updates of a stage and all its student submissions.
 */
export function subscribeInstructorCloudStage(
  rawCode: string,
  onSnapshotUpdate: (snapshot: StageSessionSnapshot | null) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  const code = sanitizeStageCode(rawCode);
  const ownerUid = auth.currentUser?.uid ?? '';
  const curEmail = auth.currentUser?.email ? normalizeEmailKey(auth.currentUser.email) : '';
  const isRoot = isBootstrappedAdminEmail(curEmail);
  let latestMeta: CloudStageSummary | null = null;
  let latestStudents: StageStudentRecord[] = [];
  let directiveSeq = 0;

  const emitCombined = () => {
    if (!latestMeta) {
      onSnapshotUpdate(null);
      return;
    }
    onSnapshotUpdate({
      code: latestMeta.code,
      clubName: latestMeta.clubName,
      groupName: latestMeta.groupName,
      instructorName: latestMeta.instructorName,
      scheduledDate: latestMeta.scheduledDate,
      selectedModules: latestMeta.selectedModules,
      includeQuiz: latestMeta.includeQuiz,
      instructorNote: latestMeta.instructorNote,
      isOpen: latestMeta.isOpen,
      allowGuestTracking: latestMeta.allowGuestTracking,
      activeDirective: latestMeta.activeDirective,
      directiveSeq,
      createdAtMs: latestMeta.createdAtMs,
      students: latestStudents,
      source: 'cloud',
    });
  };

  const unsubMeta = onSnapshot(
    doc(db, 'school_stages', code),
    (snap) => {
      if (!snap.exists()) {
        latestMeta = null;
        emitCombined();
        return;
      }
      const next = parseStageSummary(snap.id, snap.data() as Record<string, unknown>);
      if (latestMeta && latestMeta.activeDirective !== next.activeDirective) {
        directiveSeq += 1;
      }
      latestMeta = next;
      emitCombined();
    },
    (err) => {
      console.error('Stage meta listener error:', err);
      onError?.('Impossible de synchroniser cette séance enregistrée.');
    },
  );

  const subQuery = isRoot
    ? query(
        collection(db, 'school_stages', code, 'submissions'),
        where('stageCode', '==', code),
        limit(60),
      )
    : query(
        collection(db, 'school_stages', code, 'submissions'),
        where('stageCode', '==', code),
        where('stageOwnerUid', '==', ownerUid),
        limit(60),
      );

  const unsubSubs = onSnapshot(
    subQuery,
    (snap) => {
      const list: StageStudentRecord[] = [];
      snap.forEach((docSnap) => {
        list.push(parseSubmissionRecord(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      list.sort((a, b) => a.joinedAtMs - b.joinedAtMs);
      latestStudents = list;
      emitCombined();
    },
    (err) => {
      console.error('Stage submissions listener error:', err);
      onError?.('Impossible de charger les résultats élèves.');
    },
  );

  return () => {
    unsubMeta();
    unsubSubs();
  };
}

/**
 * Subscribes a connected student to the stage metadata (program, note, and live directives).
 */
export function subscribeStudentCloudStage(
  rawCode: string,
  onMetaUpdate: (summary: CloudStageSummary | null) => void,
): Unsubscribe {
  const code = sanitizeStageCode(rawCode);
  return onSnapshot(
    doc(db, 'school_stages', code),
    (snap) => {
      if (!snap.exists()) {
        onMetaUpdate(null);
        return;
      }
      onMetaUpdate(parseStageSummary(snap.id, snap.data() as Record<string, unknown>));
    },
    () => {
      onMetaUpdate(null);
    },
  );
}

export interface StudentCloudSubmissionSummary {
  studentName: string;
  completedModules: Record<SchoolModuleId, boolean>;
  bestQuizScore: number | null;
  bestFinalCourseSec: number | null;
}

/**
 * Fetches the student's existing Firestore submission for a stage (using Google UID if signed in,
 * or the device-scoped guest ID when `allowGuest` is true).
 */
export async function fetchStudentCloudSubmission(
  rawCode: string,
  options?: { allowGuest?: boolean },
): Promise<StudentCloudSubmissionSummary | null> {
  const user = auth.currentUser;
  const studentUid =
    user && user.emailVerified
      ? user.uid
      : options?.allowGuest
        ? getOrCreateGuestStudentId()
        : null;
  if (!studentUid) return null;
  const code = sanitizeStageCode(rawCode);
  if (code.length < 4) return null;
  try {
    const snap = await getDoc(doc(db, 'school_stages', code, 'submissions', studentUid));
    if (!snap.exists()) return null;
    const rec = parseSubmissionRecord(snap.id, snap.data() as Record<string, unknown>);
    return {
      studentName: rec.name,
      completedModules: rec.completedModules,
      bestQuizScore: rec.bestQuizScore,
      bestFinalCourseSec: rec.bestFinalCourseSec,
    };
  } catch {
    return null;
  }
}

/**
 * Creates or updates the student's permanent preparation record in Firestore for a given cloud stage,
 * returning the merged server state so multi-device progress stays synchronized both ways.
 * Supports both verified Google users and school-group guests when `stage.allowGuestTracking` is enabled.
 */
export async function upsertStudentCloudSubmission(params: {
  stage: CloudStageSummary;
  studentName: string;
  currentActivity: StageStudentActivity;
  completedModules: Record<SchoolModuleId, boolean>;
  bestQuizScore: number | null;
  bestFinalCourseSec: number | null;
}): Promise<StudentCloudSubmissionSummary> {
  const user = auth.currentUser;
  const studentUid =
    user && user.emailVerified
      ? user.uid
      : params.stage.allowGuestTracking
        ? getOrCreateGuestStudentId()
        : null;
  if (!studentUid) {
    throw new Error('Connexion Google requise pour enregistrer ta progression.');
  }
  const code = sanitizeStageCode(params.stage.code);
  const ref = doc(db, 'school_stages', code, 'submissions', studentUid);
  const path = `school_stages/${code}/submissions/${studentUid}`;

  const safeName = sanitizeStageLabel(params.studentName, 'Élève', 28);
  const safeActivity: StageStudentActivity = isValidStageActivity(params.currentActivity)
    ? params.currentActivity
    : 'intro';
  const incomingQuiz =
    typeof params.bestQuizScore === 'number' && Number.isFinite(params.bestQuizScore)
      ? Math.max(0, Math.min(6, Math.round(params.bestQuizScore)))
      : -1;
  const incomingCourse =
    typeof params.bestFinalCourseSec === 'number' &&
    Number.isFinite(params.bestFinalCourseSec) &&
    params.bestFinalCourseSec >= 1
      ? Math.min(1800, Math.round(params.bestFinalCourseSec * 10) / 10)
      : 0;

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const modFields: Record<string, boolean> = {};
      const mergedMods = createEmptyCompletedModules();
      for (const modId of ALL_SCHOOL_MODULE_IDS) {
        const done = Boolean(params.completedModules[modId]);
        modFields[`mod_${modId}`] = done;
        mergedMods[modId] = done;
      }
      await setDoc(ref, {
        uid: studentUid,
        stageCode: code,
        stageOwnerUid: params.stage.ownerUid,
        studentName: safeName,
        currentActivity: safeActivity,
        ...modFields,
        bestQuizScore: incomingQuiz,
        bestFinalCourseSec: incomingCourse,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        studentName: safeName,
        completedModules: mergedMods,
        bestQuizScore: incomingQuiz >= 0 ? incomingQuiz : null,
        bestFinalCourseSec: incomingCourse >= 1 ? incomingCourse : null,
      };
    } else {
      const prev = existingSnap.data() as Record<string, unknown>;
      const prevQuiz = typeof prev.bestQuizScore === 'number' ? Math.round(prev.bestQuizScore) : -1;
      const prevCourse =
        typeof prev.bestFinalCourseSec === 'number' && prev.bestFinalCourseSec >= 1
          ? prev.bestFinalCourseSec
          : 0;

      const mergedQuiz = Math.max(prevQuiz, incomingQuiz);
      const mergedCourse =
        prevCourse > 0 && incomingCourse > 0
          ? Math.min(prevCourse, incomingCourse)
          : Math.max(prevCourse, incomingCourse);

      const modFields: Record<string, boolean> = {};
      const mergedMods = createEmptyCompletedModules();
      for (const modId of ALL_SCHOOL_MODULE_IDS) {
        const done = Boolean(prev[`mod_${modId}`] || params.completedModules[modId]);
        modFields[`mod_${modId}`] = done;
        mergedMods[modId] = done;
      }

      await updateDoc(ref, {
        studentName: safeName,
        currentActivity: safeActivity,
        ...modFields,
        bestQuizScore: mergedQuiz,
        bestFinalCourseSec: mergedCourse,
        updatedAt: serverTimestamp(),
      });
      return {
        studentName: safeName,
        completedModules: mergedMods,
        bestQuizScore: mergedQuiz >= 0 ? mergedQuiz : null,
        bestFinalCourseSec: mergedCourse >= 1 ? mergedCourse : null,
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
