import crypto from 'node:crypto';
import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { SchoolModuleId } from '../src/sim/schoolCurriculum.ts';
import {
  DEFAULT_STANDARD_STAGE_MODULES,
  generateStageCode,
  isValidStageActivity,
  sanitizeCompletedModules,
  sanitizeSelectedModules,
  sanitizeStageCode,
  sanitizeStageLabel,
  STAGE_MODULE_IDS,
  type StageClientToServerMessage,
  type StageServerToClientMessage,
  type StageSessionSnapshot,
  type StageStudentRecord,
} from '../src/sim/stageTypes.ts';

import {
  createSecretToken,
  safeTokenEqual,
  SlidingWindowRateLimiter,
} from './securityUtils.ts';

interface StageServerStudent extends StageStudentRecord {
  ws: WebSocket | null;
  studentToken: string;
}

interface StageServerSession {
  code: string;
  hostToken: string;
  hostWs: WebSocket | null;
  clubName: string;
  groupName: string;
  instructorName: string;
  scheduledDate: string;
  selectedModules: SchoolModuleId[];
  includeQuiz: boolean;
  instructorNote: string;
  activeDirective: SchoolModuleId | null;
  directiveSeq: number;
  createdAtMs: number;
  lastActivityMs: number;
  students: Map<string, StageServerStudent>;
}

const MAX_STUDENTS_PER_STAGE = 45;
const MAX_STAGE_SESSIONS = 60;
const WS_MAX_PAYLOAD_BYTES = 64 * 1024;
const STAGE_IDLE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function sendStageMsg(ws: WebSocket | null, msg: StageServerToClientMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // Ignore transient broken-pipe mobile socket errors
  }
}

function buildStageSnapshot(session: StageServerSession): StageSessionSnapshot {
  const students: StageStudentRecord[] = [];
  for (const s of session.students.values()) {
    const { ws: _ws, studentToken: _st, ...pub } = s;
    students.push({
      ...pub,
      completedModules: { ...pub.completedModules },
    });
  }
  students.sort((a, b) => a.joinedAtMs - b.joinedAtMs);
  return {
    code: session.code,
    clubName: session.clubName,
    groupName: session.groupName,
    instructorName: session.instructorName,
    scheduledDate: session.scheduledDate,
    selectedModules: [...session.selectedModules],
    includeQuiz: session.includeQuiz,
    instructorNote: session.instructorNote,
    isOpen: true,
    activeDirective: session.activeDirective,
    directiveSeq: session.directiveSeq,
    createdAtMs: session.createdAtMs,
    students,
    source: 'live',
  };
}

function broadcastStageSnapshot(session: StageServerSession): void {
  const snapshot = buildStageSnapshot(session);
  const payload = JSON.stringify({
    type: 'stage:snapshot',
    snapshot,
  } satisfies StageServerToClientMessage);

  if (session.hostWs && session.hostWs.readyState === WebSocket.OPEN) {
    try {
      session.hostWs.send(payload);
    } catch {
      // ignore
    }
  }
  for (const st of session.students.values()) {
    if (st.ws && st.ws.readyState === WebSocket.OPEN) {
      try {
        st.ws.send(payload);
      } catch {
        // ignore
      }
    }
  }
}

function sanitizeQuizScore(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  return Math.max(0, Math.min(6, Math.round(raw)));
}

function sanitizeFinalCourseSec(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 1) return null;
  return Math.min(1800, Math.round(raw * 10) / 10);
}

export function createStageWebSocketServer(server: http.Server): WebSocketServer {
  const stageWss = new WebSocketServer({ noServer: true, maxPayload: WS_MAX_PAYLOAD_BYTES });
  const sessions = new Map<string, StageServerSession>();

  // Periodic keep-alive ping & stale session cleanup
  const keepAliveTimer = setInterval(() => {
    const now = Date.now();
    for (const [code, sess] of sessions.entries()) {
      if (now - sess.lastActivityMs > STAGE_IDLE_TTL_MS) {
        sessions.delete(code);
      }
    }
    for (const client of stageWss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.ping();
        } catch {
          // ignore
        }
      }
    }
  }, 30_000);

  server.on('close', () => clearInterval(keepAliveTimer));

  stageWss.on('connection', (ws) => {
    let role: 'none' | 'host' | 'student' = 'none';
    let currentSession: StageServerSession | null = null;
    let currentStudentId: string | null = null;
    const rateLimiter = new SlidingWindowRateLimiter();

    ws.on('error', () => {
      // Handled by close event
    });

    const detachCurrent = () => {
      if (!currentSession) return;
      if (role === 'host' && currentSession.hostWs === ws) {
        currentSession.hostWs = null;
      } else if (role === 'student' && currentStudentId) {
        const st = currentSession.students.get(currentStudentId);
        if (st && st.ws === ws) {
          st.ws = null;
          st.connected = false;
          st.lastSeenMs = Date.now();
          broadcastStageSnapshot(currentSession);
        }
      }
      currentSession = null;
      currentStudentId = null;
      role = 'none';
    };

    ws.on('message', (raw) => {
      try {
      let msg: StageClientToServerMessage;
      try {
        const parsed: unknown = JSON.parse(String(raw));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        msg = parsed as StageClientToServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'stage:ping') {
        sendStageMsg(ws, { type: 'stage:pong' });
        return;
      }

      if (msg.type === 'stage:create') {
        if (!rateLimiter.allow('stage_ctrl', 8, 60_000)) {
          sendStageMsg(ws, {
            type: 'stage:error',
            code: 'RATE_LIMITED',
            message: 'Trop de séances créées récemment. Patiente une minute.',
          });
          return;
        }
        detachCurrent();
        if (sessions.size >= MAX_STAGE_SESSIONS) {
          const nowCheck = Date.now();
          for (const [existingCode, sess] of sessions.entries()) {
            if (nowCheck - sess.lastActivityMs > STAGE_IDLE_TTL_MS || (!sess.hostWs && sess.students.size === 0)) {
              sessions.delete(existingCode);
            }
          }
          if (sessions.size >= MAX_STAGE_SESSIONS) {
            sendStageMsg(ws, {
              type: 'stage:error',
              code: 'STAGE_CAPACITY',
              message: 'Capacité maximale de séances simultanées atteinte. Réessaie plus tard.',
            });
            return;
          }
        }
        const preferred = msg.preferredCode ? sanitizeStageCode(msg.preferredCode) : '';
        let code =
          preferred.length >= 4 && !sessions.has(preferred) ? preferred : generateStageCode(6);
        while (sessions.has(code)) {
          code = generateStageCode(6);
        }
        const hostToken = createSecretToken(16);
        const now = Date.now();
        const session: StageServerSession = {
          code,
          hostToken,
          hostWs: ws,
          clubName: sanitizeStageLabel(msg.clubName, 'CVBM · Plage de Lestrevet', 52),
          groupName: sanitizeStageLabel(msg.groupName, 'Séance École', 42),
          instructorName: sanitizeStageLabel(msg.instructorName, 'Moniteur CVBM', 32),
          scheduledDate: typeof msg.scheduledDate === 'string' ? msg.scheduledDate.trim().slice(0, 24) : '',
          selectedModules: msg.selectedModules
            ? sanitizeSelectedModules(msg.selectedModules)
            : [...DEFAULT_STANDARD_STAGE_MODULES],
          includeQuiz: typeof msg.includeQuiz === 'boolean' ? msg.includeQuiz : true,
          instructorNote:
            typeof msg.instructorNote === 'string' ? msg.instructorNote.trim().slice(0, 180) : '',
          activeDirective: null,
          directiveSeq: 0,
          createdAtMs: now,
          lastActivityMs: now,
          students: new Map(),
        };
        sessions.set(code, session);
        currentSession = session;
        role = 'host';
        sendStageMsg(ws, {
          type: 'stage:host_created',
          code,
          hostToken,
          snapshot: buildStageSnapshot(session),
        });
        return;
      }

      if (msg.type === 'stage:resume_host') {
        if (!rateLimiter.allow('stage_ctrl', 12, 60_000)) return;
        detachCurrent();
        const code = sanitizeStageCode(msg.code || '');
        const session = sessions.get(code);
        if (!session || !safeTokenEqual(session.hostToken, msg.hostToken)) {
          sendStageMsg(ws, {
            type: 'stage:error',
            code: 'STAGE_NOT_FOUND',
            message: 'Séance expirée ou introuvable. Vous pouvez en ouvrir une nouvelle.',
          });
          return;
        }
        session.hostWs = ws;
        session.lastActivityMs = Date.now();
        currentSession = session;
        role = 'host';
        sendStageMsg(ws, {
          type: 'stage:host_created',
          code: session.code,
          hostToken: session.hostToken,
          snapshot: buildStageSnapshot(session),
        });
        return;
      }

      if (msg.type === 'stage:set_directive') {
        if (role !== 'host' || !currentSession) return;
        const mod =
          msg.moduleId !== null && (STAGE_MODULE_IDS as readonly string[]).includes(msg.moduleId)
            ? msg.moduleId
            : null;
        currentSession.activeDirective = mod;
        currentSession.directiveSeq += 1;
        currentSession.lastActivityMs = Date.now();
        broadcastStageSnapshot(currentSession);
        return;
      }

      if (msg.type === 'stage:remove_student') {
        if (role !== 'host' || !currentSession) return;
        const st = currentSession.students.get(msg.studentId);
        if (!st) return;
        if (st.ws && st.ws.readyState === WebSocket.OPEN) {
          sendStageMsg(st.ws, {
            type: 'stage:closed',
            reason: 'Retiré de la séance par le moniteur.',
          });
        }
        currentSession.students.delete(msg.studentId);
        currentSession.lastActivityMs = Date.now();
        broadcastStageSnapshot(currentSession);
        return;
      }

      if (msg.type === 'stage:close') {
        if (role !== 'host' || !currentSession) return;
        const closing = currentSession;
        sessions.delete(closing.code);
        for (const st of closing.students.values()) {
          sendStageMsg(st.ws, {
            type: 'stage:closed',
            reason: 'Le moniteur a clôturé la séance.',
          });
        }
        currentSession = null;
        role = 'none';
        return;
      }

      if (msg.type === 'stage:join_student') {
        if (!rateLimiter.allow('stage_ctrl', 12, 60_000)) return;
        detachCurrent();
        const code = sanitizeStageCode(msg.code || '');
        const session = sessions.get(code);
        if (!session) {
          sendStageMsg(ws, {
            type: 'stage:error',
            code: 'STAGE_NOT_FOUND',
            message: `Code « ${code || '—'} » introuvable. Vérifie le code affiché par ton moniteur.`,
          });
          return;
        }
        let safeStudentId =
          typeof msg.studentId === 'string' && /^[a-zA-Z0-9_-]{4,48}$/.test(msg.studentId)
            ? msg.studentId
            : `st_${crypto.randomBytes(6).toString('hex')}`;

        let existing = session.students.get(safeStudentId);
        // Prevent spoofing another student's ID: require the secret studentToken to reclaim an existing record
        if (existing && !safeTokenEqual(existing.studentToken, msg.studentToken)) {
          safeStudentId = `st_${crypto.randomBytes(8).toString('hex')}`;
          existing = undefined;
        }

        if (!existing && session.students.size >= MAX_STUDENTS_PER_STAGE) {
          sendStageMsg(ws, {
            type: 'stage:error',
            code: 'STAGE_FULL',
            message: 'Cette séance a atteint sa capacité maximale (45 élèves).',
          });
          return;
        }

        const now = Date.now();
        const safeName = sanitizeStageLabel(msg.name || '', 'Élève', 28);
        const safeModules = sanitizeCompletedModules(msg.completedModules);
        const safeQuiz = sanitizeQuizScore(msg.bestQuizScore);
        const safeFinalSec = sanitizeFinalCourseSec(msg.bestFinalCourseSec);
        const safeActivity = isValidStageActivity(msg.currentActivity)
          ? msg.currentActivity
          : 'intro';

        let issuedStudentToken: string;
        if (existing) {
          existing.ws = ws;
          existing.connected = true;
          existing.name = safeName;
          existing.currentActivity = safeActivity;
          existing.lastSeenMs = now;
          for (const key of STAGE_MODULE_IDS) {
            existing.completedModules[key] = Boolean(
              existing.completedModules[key] || safeModules[key],
            );
          }
          if (safeQuiz !== null) {
            existing.bestQuizScore =
              existing.bestQuizScore === null
                ? safeQuiz
                : Math.max(existing.bestQuizScore, safeQuiz);
          }
          if (safeFinalSec !== null) {
            existing.bestFinalCourseSec =
              existing.bestFinalCourseSec === null
                ? safeFinalSec
                : Math.min(existing.bestFinalCourseSec, safeFinalSec);
          }
          issuedStudentToken = existing.studentToken;
        } else {
          issuedStudentToken = createSecretToken(16);
          session.students.set(safeStudentId, {
            id: safeStudentId,
            name: safeName,
            connected: true,
            joinedAtMs: now,
            lastSeenMs: now,
            currentActivity: safeActivity,
            completedModules: safeModules,
            bestQuizScore: safeQuiz,
            bestFinalCourseSec: safeFinalSec,
            source: 'live',
            ws,
            studentToken: issuedStudentToken,
          });
        }

        session.lastActivityMs = now;
        currentSession = session;
        currentStudentId = safeStudentId;
        role = 'student';

        sendStageMsg(ws, {
          type: 'stage:student_joined',
          studentId: safeStudentId,
          studentToken: issuedStudentToken,
          snapshot: buildStageSnapshot(session),
        });
        broadcastStageSnapshot(session);
        return;
      }

      if (msg.type === 'stage:student_progress') {
        if (!rateLimiter.allow('stage_prog', 15, 10_000)) return;
        if (role !== 'student' || !currentSession || !currentStudentId) return;
        const st = currentSession.students.get(currentStudentId);
        if (!st) return;
        if (typeof msg.name === 'string' && msg.name.trim().length > 0) {
          st.name = sanitizeStageLabel(msg.name, st.name, 28);
        }
        if (isValidStageActivity(msg.currentActivity)) {
          st.currentActivity = msg.currentActivity;
        }
        const safeModules = sanitizeCompletedModules(msg.completedModules);
        for (const key of STAGE_MODULE_IDS) {
          st.completedModules[key] = Boolean(st.completedModules[key] || safeModules[key]);
        }
        const safeQuiz = sanitizeQuizScore(msg.bestQuizScore);
        if (safeQuiz !== null) {
          st.bestQuizScore =
            st.bestQuizScore === null ? safeQuiz : Math.max(st.bestQuizScore, safeQuiz);
        }
        const safeFinalSec = sanitizeFinalCourseSec(msg.bestFinalCourseSec);
        if (safeFinalSec !== null) {
          st.bestFinalCourseSec =
            st.bestFinalCourseSec === null
              ? safeFinalSec
              : Math.min(st.bestFinalCourseSec, safeFinalSec);
        }
        st.connected = true;
        st.lastSeenMs = Date.now();
        currentSession.lastActivityMs = st.lastSeenMs;
        broadcastStageSnapshot(currentSession);
        return;
      }

      if (msg.type === 'stage:leave') {
        detachCurrent();
      }
      } catch {
        // Ignore malformed stage frames cleanly
      }
    });

    ws.on('close', () => {
      detachCurrent();
    });
  });

  return stageWss;
}
