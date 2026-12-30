import type { SchoolModuleId } from './schoolCurriculum';
import type {
  StageClientToServerMessage,
  StageServerToClientMessage,
  StageSessionSnapshot,
  StageStudentActivity,
} from './stageTypes';

export type StageRole = 'none' | 'host' | 'student';

export interface StageClientState {
  role: StageRole;
  connected: boolean;
  session: StageSessionSnapshot | null;
  studentId: string;
  error: string | null;
}

interface PersistedHostCredentials {
  code: string;
  hostToken: string;
}

interface PersistedStudentCredentials {
  code: string;
  name: string;
}

const HOST_STORAGE_KEY = 'cvbm_stage_host_v1';
const STUDENT_ID_STORAGE_KEY = 'cvbm_stage_student_id_v1';
const STUDENT_SESSION_STORAGE_KEY = 'cvbm_stage_student_session_v1';

function getOrCreateStudentId(): string {
  try {
    const existing = window.localStorage.getItem(STUDENT_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,48}$/.test(existing)) return existing;
    const created = `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(STUDENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

export function loadPersistedHostCredentials(): PersistedHostCredentials | null {
  try {
    const raw = window.localStorage.getItem(HOST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedHostCredentials>;
    if (typeof parsed.code === 'string' && typeof parsed.hostToken === 'string') {
      return { code: parsed.code, hostToken: parsed.hostToken };
    }
    return null;
  } catch {
    return null;
  }
}

function savePersistedHostCredentials(creds: PersistedHostCredentials | null): void {
  try {
    if (!creds) {
      window.localStorage.removeItem(HOST_STORAGE_KEY);
    } else {
      window.localStorage.setItem(HOST_STORAGE_KEY, JSON.stringify(creds));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadPersistedStudentSession(): PersistedStudentCredentials | null {
  try {
    const raw = window.localStorage.getItem(STUDENT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedStudentCredentials>;
    if (typeof parsed.code === 'string' && typeof parsed.name === 'string') {
      return { code: parsed.code, name: parsed.name };
    }
    return null;
  } catch {
    return null;
  }
}

function savePersistedStudentSession(creds: PersistedStudentCredentials | null): void {
  try {
    if (!creds) {
      window.localStorage.removeItem(STUDENT_SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(STUDENT_SESSION_STORAGE_KEY, JSON.stringify(creds));
    }
  } catch {
    // ignore storage errors
  }
}

export function buildStageShareUrl(code: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('stage', code.toUpperCase());
  return url.toString();
}

export class SchoolStageClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private pendingMessage: StageClientToServerMessage | null = null;
  private hostCreds: PersistedHostCredentials | null = null;
  private studentJoinPayload: Extract<
    StageClientToServerMessage,
    { type: 'stage:join_student' }
  > | null = null;
  private intentionalClose = false;
  private listeners = new Set<(state: StageClientState) => void>();

  private state: StageClientState = {
    role: 'none',
    connected: false,
    session: null,
    studentId: getOrCreateStudentId(),
    error: null,
  };

  public getState(): StageClientState {
    return this.state;
  }

  public subscribe(listener: (state: StageClientState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(partial: Partial<StageClientState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/stage`;
  }

  private ensureSocket(onOpenPayload?: StageClientToServerMessage): void {
    if (onOpenPayload) {
      this.pendingMessage = onOpenPayload;
    }
    this.intentionalClose = false;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (this.pendingMessage) {
        this.sendRaw(this.pendingMessage);
        this.pendingMessage = null;
      }
      return;
    }

    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }

    try {
      const socket = new WebSocket(this.getWsUrl());
      this.ws = socket;

      socket.onopen = () => {
        if (this.ws !== socket) return;
        this.emit({ connected: true, error: null });
        this.startPing();
        if (this.pendingMessage) {
          this.sendRaw(this.pendingMessage);
          this.pendingMessage = null;
        } else if (this.hostCreds) {
          this.sendRaw({
            type: 'stage:resume_host',
            code: this.hostCreds.code,
            hostToken: this.hostCreds.hostToken,
          });
        } else if (this.studentJoinPayload) {
          this.sendRaw(this.studentJoinPayload);
        }
      };

      socket.onmessage = (ev) => {
        if (this.ws !== socket) return;
        let msg: StageServerToClientMessage;
        try {
          msg = JSON.parse(String(ev.data)) as StageServerToClientMessage;
        } catch {
          return;
        }

        if (msg.type === 'stage:host_created') {
          this.hostCreds = { code: msg.code, hostToken: msg.hostToken };
          savePersistedHostCredentials(this.hostCreds);
          savePersistedStudentSession(null);
          this.studentJoinPayload = null;
          this.emit({
            role: 'host',
            connected: true,
            session: msg.snapshot,
            error: null,
          });
          return;
        }

        if (msg.type === 'stage:student_joined') {
          if (this.studentJoinPayload) {
            this.studentJoinPayload = {
              ...this.studentJoinPayload,
              studentId: msg.studentId,
              studentToken: msg.studentToken ?? this.studentJoinPayload.studentToken,
            };
            savePersistedStudentSession({
              code: msg.snapshot.code,
              name: this.studentJoinPayload.name,
            });
          }
          this.emit({
            role: 'student',
            connected: true,
            studentId: msg.studentId,
            session: msg.snapshot,
            error: null,
          });
          return;
        }

        if (msg.type === 'stage:snapshot') {
          this.emit({
            session: msg.snapshot,
            error: null,
          });
          return;
        }

        if (msg.type === 'stage:closed') {
          this.hostCreds = null;
          this.studentJoinPayload = null;
          savePersistedHostCredentials(null);
          savePersistedStudentSession(null);
          this.emit({
            role: 'none',
            session: null,
            error: msg.reason,
          });
          return;
        }

        if (msg.type === 'stage:error') {
          if (msg.code === 'STAGE_NOT_FOUND') {
            if (this.hostCreds) {
              this.hostCreds = null;
              savePersistedHostCredentials(null);
            }
            if (this.studentJoinPayload) {
              this.studentJoinPayload = null;
              savePersistedStudentSession(null);
            }
          }
          this.emit({ error: msg.message });
        }
      };

      socket.onclose = () => {
        if (this.ws !== socket) return;
        this.ws = null;
        this.stopPing();
        this.emit({ connected: false });

        if (!this.intentionalClose && (this.hostCreds || this.studentJoinPayload)) {
          this.scheduleReconnect();
        }
      };

      socket.onerror = () => {
        // Handled cleanly by onclose
      };
    } catch {
      this.emit({ connected: false, error: 'Connexion au serveur de séance impossible.' });
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.hostCreds || this.studentJoinPayload) {
        this.ensureSocket();
      }
    }, 2400);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendRaw({ type: 'stage:ping' });
      }
    }, 25_000);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendRaw(msg: StageClientToServerMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // ignore
    }
  }

  public createStage(params: {
    clubName: string;
    groupName: string;
    instructorName: string;
    preferredCode?: string;
    scheduledDate?: string;
    selectedModules?: SchoolModuleId[];
    includeQuiz?: boolean;
    instructorNote?: string;
  }): void {
    this.emit({ error: null });
    this.ensureSocket({
      type: 'stage:create',
      clubName: params.clubName,
      groupName: params.groupName,
      instructorName: params.instructorName,
      preferredCode: params.preferredCode,
      scheduledDate: params.scheduledDate,
      selectedModules: params.selectedModules,
      includeQuiz: params.includeQuiz,
      instructorNote: params.instructorNote,
    });
  }

  public resumeHost(code: string, hostToken: string): void {
    this.hostCreds = { code, hostToken };
    this.emit({ error: null });
    this.ensureSocket({
      type: 'stage:resume_host',
      code,
      hostToken,
    });
  }

  public setDirective(moduleId: SchoolModuleId | null): void {
    if (this.state.role !== 'host') return;
    this.sendRaw({ type: 'stage:set_directive', moduleId });
  }

  public removeStudent(studentId: string): void {
    if (this.state.role !== 'host') return;
    this.sendRaw({ type: 'stage:remove_student', studentId });
  }

  public closeStage(): void {
    if (this.state.role === 'host') {
      this.sendRaw({ type: 'stage:close' });
    }
    this.hostCreds = null;
    savePersistedHostCredentials(null);
    this.disconnect();
  }

  public joinAsStudent(params: {
    code: string;
    name: string;
    currentActivity: StageStudentActivity;
    completedModules: Record<SchoolModuleId, boolean>;
    bestQuizScore: number | null;
    bestFinalCourseSec: number | null;
  }): void {
    const payload: Extract<StageClientToServerMessage, { type: 'stage:join_student' }> = {
      type: 'stage:join_student',
      code: params.code.trim().toUpperCase(),
      studentId: this.state.studentId,
      studentToken:
        this.studentJoinPayload?.code === params.code.trim().toUpperCase()
          ? this.studentJoinPayload.studentToken
          : undefined,
      name: params.name.trim() || 'Élève',
      currentActivity: params.currentActivity,
      completedModules: { ...params.completedModules },
      bestQuizScore: params.bestQuizScore,
      bestFinalCourseSec: params.bestFinalCourseSec,
    };
    this.studentJoinPayload = payload;
    this.hostCreds = null;
    savePersistedHostCredentials(null);
    this.emit({ error: null });
    this.ensureSocket(payload);
  }

  public syncStudentProgress(params: {
    name?: string;
    currentActivity: StageStudentActivity;
    completedModules: Record<SchoolModuleId, boolean>;
    bestQuizScore: number | null;
    bestFinalCourseSec: number | null;
  }): void {
    if (this.studentJoinPayload) {
      this.studentJoinPayload = {
        ...this.studentJoinPayload,
        name: params.name?.trim() || this.studentJoinPayload.name,
        currentActivity: params.currentActivity,
        completedModules: { ...params.completedModules },
        bestQuizScore: params.bestQuizScore,
        bestFinalCourseSec: params.bestFinalCourseSec,
      };
    }
    if (this.state.role !== 'student') return;
    this.sendRaw({
      type: 'stage:student_progress',
      name: params.name,
      currentActivity: params.currentActivity,
      completedModules: { ...params.completedModules },
      bestQuizScore: params.bestQuizScore,
      bestFinalCourseSec: params.bestFinalCourseSec,
    });
  }

  public leaveStage(): void {
    if (this.state.role === 'student') {
      this.sendRaw({ type: 'stage:leave' });
    }
    this.studentJoinPayload = null;
    savePersistedStudentSession(null);
    this.disconnect();
  }

  public clearError(): void {
    if (this.state.error !== null) {
      this.emit({ error: null });
    }
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.stopPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.emit({
      role: 'none',
      connected: false,
      session: null,
      error: null,
    });
  }
}
