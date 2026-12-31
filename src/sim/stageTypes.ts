import {
  ALL_SCHOOL_MODULE_IDS,
  createEmptyCompletedModules,
  DEFAULT_STANDARD_STAGE_MODULES,
  sanitizeSelectedModules,
  type SchoolModuleId,
} from './schoolCurriculum.ts';

export type StageStudentActivity = SchoolModuleId | 'intro' | 'quiz';

export interface StageStudentRecord {
  id: string;
  name: string;
  connected: boolean;
  joinedAtMs: number;
  lastSeenMs: number;
  currentActivity: StageStudentActivity;
  completedModules: Record<SchoolModuleId, boolean>;
  bestQuizScore: number | null;
  bestFinalCourseSec: number | null;
  source?: 'cloud' | 'live';
  isGuest?: boolean;
}

export interface StageSessionSnapshot {
  code: string;
  clubName: string;
  groupName: string;
  instructorName: string;
  scheduledDate?: string;
  selectedModules: SchoolModuleId[];
  includeQuiz: boolean;
  instructorNote?: string;
  isOpen?: boolean;
  allowGuestTracking?: boolean;
  activeDirective: SchoolModuleId | null;
  directiveSeq: number;
  createdAtMs: number;
  students: StageStudentRecord[];
  source?: 'cloud' | 'live';
}

export type StageClientToServerMessage =
  | {
      type: 'stage:create';
      clubName: string;
      groupName: string;
      instructorName: string;
      preferredCode?: string;
      scheduledDate?: string;
      selectedModules?: SchoolModuleId[];
      includeQuiz?: boolean;
      instructorNote?: string;
    }
  | {
      type: 'stage:resume_host';
      code: string;
      hostToken: string;
    }
  | {
      type: 'stage:set_directive';
      moduleId: SchoolModuleId | null;
    }
  | {
      type: 'stage:remove_student';
      studentId: string;
    }
  | {
      type: 'stage:close';
    }
  | {
      type: 'stage:join_student';
      code: string;
      studentId: string;
      studentToken?: string;
      name: string;
      currentActivity: StageStudentActivity;
      completedModules: Record<SchoolModuleId, boolean>;
      bestQuizScore: number | null;
      bestFinalCourseSec: number | null;
    }
  | {
      type: 'stage:student_progress';
      name?: string;
      currentActivity: StageStudentActivity;
      completedModules: Record<SchoolModuleId, boolean>;
      bestQuizScore: number | null;
      bestFinalCourseSec: number | null;
    }
  | {
      type: 'stage:leave';
    }
  | {
      type: 'stage:ping';
    };

export type StageServerToClientMessage =
  | {
      type: 'stage:host_created';
      code: string;
      hostToken: string;
      snapshot: StageSessionSnapshot;
    }
  | {
      type: 'stage:snapshot';
      snapshot: StageSessionSnapshot;
    }
  | {
      type: 'stage:student_joined';
      studentId: string;
      studentToken?: string;
      snapshot: StageSessionSnapshot;
    }
  | {
      type: 'stage:closed';
      reason: string;
    }
  | {
      type: 'stage:error';
      code: string;
      message: string;
    }
  | {
      type: 'stage:pong';
    };

const STAGE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateStageCode(length = 6): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += STAGE_CODE_ALPHABET[Math.floor(Math.random() * STAGE_CODE_ALPHABET.length)];
  }
  return out;
}

export function sanitizeStageCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function sanitizeStageLabel(raw: string, fallback: string, maxLen = 48): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

export const STAGE_MODULE_IDS: readonly SchoolModuleId[] = ALL_SCHOOL_MODULE_IDS;

export function sanitizeCompletedModules(
  raw: unknown,
): Record<SchoolModuleId, boolean> {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out = createEmptyCompletedModules();
  for (const id of ALL_SCHOOL_MODULE_IDS) {
    out[id] = Boolean(obj[id]);
  }
  return out;
}

export function isValidStageActivity(raw: unknown): raw is StageStudentActivity {
  if (raw === 'intro' || raw === 'quiz') return true;
  return typeof raw === 'string' && (STAGE_MODULE_IDS as readonly string[]).includes(raw);
}

export { DEFAULT_STANDARD_STAGE_MODULES, sanitizeSelectedModules };
