import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Award,
  Calendar,
  Check,
  Cloud,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FolderOpen,
  Lock,
  LogIn,
  LogOut,
  Maximize2,
  Mic,
  Play,
  Plus,
  Printer,
  Projector,
  QrCode,
  Radio,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  downloadClubDiplomaPng,
  downloadStageSessionCsv,
} from '../sim/diplomaGenerator';
import {
  ALL_SCHOOL_MODULE_IDS,
  computeSchoolPrepStatus,
  DEFAULT_SCHOOL_CLUB_NAME,
  DEFAULT_STANDARD_STAGE_MODULES,
  formatSchoolDurationSec,
  SCHOOL_CATEGORY_LABELS,
  SCHOOL_MODULES,
  SCHOOL_PROGRAM_PRESETS,
  SCHOOL_QUIZ_QUESTIONS,
  type SchoolModuleCategory,
  type SchoolModuleId,
  type SchoolProgressState,
} from '../sim/schoolCurriculum';
import { buildStageShareUrl, type StageClientState } from '../sim/stageClient';
import {
  BOOTSTRAPPED_ADMIN_ENTRIES,
  isBootstrappedAdminEmail,
  lookupCloudStage,
  type CloudStageSummary,
  type ClubInstructorRecord,
} from '../sim/stageFirestore';
import type { StageStudentActivity } from '../sim/stageTypes';
import type { VoiceClipKey, VoiceClipRecord } from '../sim/voiceClips';
import { InstructorVoiceStudio } from './InstructorVoiceStudio';
import { StageProjectorOverlay } from './StageProjectorOverlay';
import { StagePrintableReport } from './StagePrintableReport';

export type SchoolModalAccessMode = 'student' | 'admin';

interface SchoolStageModalProps {
  open: boolean;
  defaultMode?: SchoolModalAccessMode;
  initialJoinCode?: string | null;
  stageState: StageClientState;
  schoolProgress: SchoolProgressState;
  firebaseUser: User | null;
  isAuthorizedInstructor: boolean;
  checkingInstructorAccess: boolean;
  instructorsList: ClubInstructorRecord[];
  loadingInstructors: boolean;
  cloudStages: CloudStageSummary[];
  loadingCloudStages: boolean;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onAddInstructor: (params: { email: string; displayName: string }) => Promise<void>;
  onRemoveInstructor: (email: string) => Promise<void>;
  onCreateCloudStage: (params: {
    clubName: string;
    groupName: string;
    instructorName: string;
    scheduledDate: string;
    selectedModules: SchoolModuleId[];
    includeQuiz: boolean;
    instructorNote: string;
    allowGuestTracking: boolean;
  }) => Promise<void>;
  onUpdateCloudStageProgram: (
    code: string,
    patch: {
      groupName?: string;
      scheduledDate?: string;
      selectedModules?: SchoolModuleId[];
      includeQuiz?: boolean;
      instructorNote?: string;
      isOpen?: boolean;
      allowGuestTracking?: boolean;
    },
  ) => Promise<void>;
  onOpenCloudStageAsHost: (code: string) => void;
  onDeleteCloudStage: (code: string) => Promise<void>;
  onBackToCloudStageList: () => void;
  onCreateLiveStage: (params: {
    clubName: string;
    groupName: string;
    instructorName: string;
    scheduledDate: string;
    selectedModules: SchoolModuleId[];
    includeQuiz: boolean;
    instructorNote: string;
  }) => void;
  onSetDirective: (moduleId: SchoolModuleId | null) => void;
  onRemoveStudent: (studentId: string) => void;
  onCloseStage: () => void;
  onJoinCloudStageAsStudent: (params: {
    stage: CloudStageSummary;
    name: string;
  }) => Promise<void>;
  onJoinCloudStageAsGuest: (params: {
    stage: CloudStageSummary;
    name: string;
  }) => void;
  onJoinLiveStageAsStudent: (params: { code: string; name: string }) => void;
  onLeaveStage: () => void;
  voiceClips: Record<string, VoiceClipRecord>;
  onSaveVoiceClip: (params: {
    clipKey: VoiceClipKey;
    audioDataUrl: string;
    durationSec: number;
    recordedByName: string;
  }) => Promise<void>;
  onDeleteVoiceClip: (clipKey: VoiceClipKey) => Promise<void>;
  onLaunchModule: (moduleId: SchoolModuleId) => void;
  onClearError: () => void;
  onClose: () => void;
}

const CATEGORIES_ORDER: SchoolModuleCategory[] = ['fondamentaux', 'manoeuvres', 'securite'];

function formatActivityLabel(activity: StageStudentActivity): string {
  if (activity === 'intro') return 'Accueil École';
  if (activity === 'quiz') return 'Quiz sécurité';
  const mod = SCHOOL_MODULES.find((m) => m.id === activity);
  return mod ? `${mod.number}. ${mod.shortTitle}` : 'En pratique';
}

function formatLastSeen(ms: number): string {
  return new Date(ms).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildAdminPortalUrl(): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('admin', '1');
  return url.toString();
}

export const SchoolStageModal: React.FC<SchoolStageModalProps> = ({
  open,
  defaultMode = 'student',
  initialJoinCode,
  stageState,
  schoolProgress,
  firebaseUser,
  isAuthorizedInstructor,
  checkingInstructorAccess,
  instructorsList,
  loadingInstructors,
  cloudStages,
  loadingCloudStages,
  onGoogleSignIn,
  onGoogleSignOut,
  onAddInstructor,
  onRemoveInstructor,
  onCreateCloudStage,
  onUpdateCloudStageProgram,
  onOpenCloudStageAsHost,
  onDeleteCloudStage,
  onBackToCloudStageList,
  onCreateLiveStage,
  onSetDirective,
  onRemoveStudent,
  onCloseStage,
  onJoinCloudStageAsStudent,
  onJoinCloudStageAsGuest,
  onJoinLiveStageAsStudent,
  onLeaveStage,
  voiceClips,
  onSaveVoiceClip,
  onDeleteVoiceClip,
  onLaunchModule,
  onClearError,
  onClose,
}) => {
  const [accessTab, setAccessTab] = useState<SchoolModalAccessMode>(
    initialJoinCode ? 'student' : defaultMode,
  );
  const [adminSubTab, setAdminSubTab] = useState<'sessions' | 'builder' | 'voices' | 'instructors'>(
    'sessions',
  );
  const [joinCode, setJoinCode] = useState(initialJoinCode ?? '');
  const [studentName, setStudentName] = useState(
    schoolProgress.studentName || firebaseUser?.displayName?.split(' ')[0] || '',
  );

  // Session Builder Form State
  const [clubName, setClubName] = useState(schoolProgress.clubName || DEFAULT_SCHOOL_CLUB_NAME);
  const [groupName, setGroupName] = useState('Séance École · Groupe 1');
  const [instructorName, setInstructorName] = useState(
    firebaseUser?.displayName?.split(' ')[0] || 'Jérôme',
  );
  const [scheduledDate, setScheduledDate] = useState('');
  const [selectedModules, setSelectedModules] = useState<SchoolModuleId[]>([
    ...DEFAULT_STANDARD_STAGE_MODULES,
  ]);
  const [includeQuiz, setIncludeQuiz] = useState<boolean>(true);
  const [instructorNote, setInstructorNote] = useState<string>('');
  const [allowGuestTracking, setAllowGuestTracking] = useState<boolean>(true);

  // Edit program modal inside host dashboard
  const [editingProgram, setEditingProgram] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editScheduledDate, setEditScheduledDate] = useState('');
  const [editModules, setEditModules] = useState<SchoolModuleId[]>([]);
  const [editIncludeQuiz, setEditIncludeQuiz] = useState(true);
  const [editNote, setEditNote] = useState('');
  const [editAllowGuestTracking, setEditAllowGuestTracking] = useState(true);
  const [savingProgram, setSavingProgram] = useState(false);

  // 2-step inline safety confirmations for destructive instructor actions
  const [confirmDeleteStageCode, setConfirmDeleteStageCode] = useState<string | null>(null);
  const [confirmDeleteActiveHost, setConfirmDeleteActiveHost] = useState(false);
  const [confirmRemoveStudentId, setConfirmRemoveStudentId] = useState<string | null>(null);
  const [confirmRemoveInstrEmail, setConfirmRemoveInstrEmail] = useState<string | null>(null);

  // Instructors management form
  const [newInstrEmail, setNewInstrEmail] = useState('');
  const [newInstrName, setNewInstrName] = useState('');
  const [instrBusy, setInstrBusy] = useState(false);
  const [instrFeedback, setInstrFeedback] = useState<string | null>(null);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrFullscreen, setQrFullscreen] = useState(false);
  const [showPrintableReport, setShowPrintableReport] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedAdminUrl, setCopiedAdminUrl] = useState(false);
  const [lookedUpStage, setLookedUpStage] = useState<CloudStageSummary | null>(null);
  const [lookingUpStage, setLookingUpStage] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setAccessTab(initialJoinCode ? 'student' : defaultMode);
      setEditingProgram(false);
      setConfirmDeleteStageCode(null);
      setConfirmDeleteActiveHost(false);
      setConfirmRemoveStudentId(null);
      setConfirmRemoveInstrEmail(null);
    }
  }, [open, defaultMode, initialJoinCode]);

  useEffect(() => {
    if (initialJoinCode) {
      setJoinCode(initialJoinCode.toUpperCase());
      setAccessTab('student');
    }
  }, [initialJoinCode]);

  useEffect(() => {
    if (!studentName) {
      const candidate =
        schoolProgress.studentName || firebaseUser?.displayName?.split(' ')[0] || '';
      if (candidate) setStudentName(candidate);
    }
  }, [schoolProgress.studentName, firebaseUser?.displayName, studentName]);

  useEffect(() => {
    if (firebaseUser?.displayName && instructorName === 'Jérôme') {
      const first = firebaseUser.displayName.split(' ')[0];
      if (first) setInstructorName(first);
    }
  }, [firebaseUser?.displayName, instructorName]);

  // Automatic cloud lookup whenever student types or scans a 4+ char code
  useEffect(() => {
    if (!open || accessTab !== 'student' || stageState.role !== 'none') return;
    const cleaned = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4) {
      setLookedUpStage(null);
      return;
    }
    let cancelled = false;
    setLookingUpStage(true);
    const timer = window.setTimeout(() => {
      void lookupCloudStage(cleaned)
        .then((found) => {
          if (!cancelled) {
            setLookedUpStage(found);
            setLookingUpStage(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setLookedUpStage(null);
            setLookingUpStage(false);
          }
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, accessTab, joinCode, stageState.role]);

  const activeSession = stageState.session;
  const shareUrl = activeSession ? buildStageShareUrl(activeSession.code) : '';

  useEffect(() => {
    if (!shareUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(shareUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  if (!open) return null;

  const toggleModuleInList = (
    list: SchoolModuleId[],
    setList: React.Dispatch<React.SetStateAction<SchoolModuleId[]>>,
    id: SchoolModuleId,
  ) => {
    setList((prev) => {
      const has = prev.includes(id);
      if (has && prev.length <= 1) return prev; // Keep at least 1 atelier
      const nextSet = new Set(prev);
      if (has) nextSet.delete(id);
      else nextSet.add(id);
      return ALL_SCHOOL_MODULE_IDS.filter((mId) => nextSet.has(mId));
    });
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleCopyAdminLink = async () => {
    try {
      await navigator.clipboard?.writeText(buildAdminPortalUrl());
      setCopiedAdminUrl(true);
      window.setTimeout(() => setCopiedAdminUrl(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleJoinCloudOrLive = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4) return;
    onClearError();
    const safeName = studentName.trim() || 'Élève';

    setSubmitting(true);
    try {
      const stage =
        lookedUpStage?.code === cleanCode ? lookedUpStage : await lookupCloudStage(cleanCode);
      if (stage) {
        if (!firebaseUser && stage.allowGuestTracking) {
          onJoinCloudStageAsGuest({ stage, name: safeName });
        } else {
          if (!firebaseUser) {
            await onGoogleSignIn();
          }
          await onJoinCloudStageAsStudent({ stage, name: safeName });
        }
      } else {
        onJoinLiveStageAsStudent({ code: cleanCode, name: safeName });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCloud = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedModules.length === 0) return;
    onClearError();
    setSubmitting(true);
    try {
      await onCreateCloudStage({
        clubName: clubName.trim() || DEFAULT_SCHOOL_CLUB_NAME,
        groupName: groupName.trim() || 'Séance École',
        instructorName: instructorName.trim() || 'Jérôme',
        scheduledDate: scheduledDate.trim(),
        selectedModules,
        includeQuiz,
        instructorNote: instructorNote.trim(),
        allowGuestTracking,
      });
      setAdminSubTab('sessions');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEditedProgram = async () => {
    if (!activeSession || editModules.length === 0) return;
    setSavingProgram(true);
    try {
      await onUpdateCloudStageProgram(activeSession.code, {
        groupName: editGroupName.trim() || activeSession.groupName,
        scheduledDate: editScheduledDate.trim(),
        selectedModules: editModules,
        includeQuiz: editIncludeQuiz,
        instructorNote: editNote.trim(),
        allowGuestTracking: editAllowGuestTracking,
      });
      setEditingProgram(false);
    } finally {
      setSavingProgram(false);
    }
  };

  const handleDuplicateStageToBuilder = (source: {
    clubName: string;
    groupName: string;
    instructorName: string;
    selectedModules: SchoolModuleId[];
    includeQuiz: boolean;
    instructorNote?: string;
    allowGuestTracking?: boolean;
  }) => {
    setClubName(source.clubName || DEFAULT_SCHOOL_CLUB_NAME);
    const baseName = source.groupName.replace(/\s*\(copie\)$/i, '').trim();
    setGroupName(`${baseName} (copie)`.slice(0, 42));
    setInstructorName(source.instructorName || 'Jérôme');
    setScheduledDate('');
    setSelectedModules(
      source.selectedModules.length > 0
        ? [...source.selectedModules]
        : [...DEFAULT_STANDARD_STAGE_MODULES],
    );
    setIncludeQuiz(source.includeQuiz !== false);
    setInstructorNote(source.instructorNote || '');
    setAllowGuestTracking(source.allowGuestTracking !== false);
    onBackToCloudStageList();
    setAccessTab('admin');
    setAdminSubTab('builder');
  };

  const handleAddInstructorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInstrFeedback(null);
    if (!newInstrEmail.trim()) return;
    setInstrBusy(true);
    try {
      await onAddInstructor({
        email: newInstrEmail.trim(),
        displayName: newInstrName.trim() || 'Moniteur CVBM',
      });
      setNewInstrEmail('');
      setNewInstrName('');
      setInstrFeedback('Moniteur autorisé ! Il peut maintenant se connecter à l’Espace Moniteur.');
    } catch (err) {
      setInstrFeedback(err instanceof Error ? err.message : 'Erreur lors de l’ajout.');
    } finally {
      setInstrBusy(false);
    }
  };

  const renderModulePickerGrid = (
    currentList: SchoolModuleId[],
    setList: React.Dispatch<React.SetStateAction<SchoolModuleId[]>>,
    quizChecked: boolean,
    setQuizChecked: (v: boolean) => void,
  ) => (
    <div className="space-y-4">
      {/* Quick Presets */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-800">Modèles rapides</span>
          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setList([...ALL_SCHOOL_MODULE_IDS])}
              className="text-sky-700 hover:underline font-semibold cursor-pointer"
            >
              Tout sélectionner (13)
            </button>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setList(['demo', 'clean_start', 'first_lap'])}
              className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
            >
              Minimal (3)
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SCHOOL_PROGRAM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setList([...preset.modules]);
                setQuizChecked(preset.includeQuiz);
              }}
              className="text-left px-3 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-sky-400 hover:bg-sky-50/40 transition-colors cursor-pointer space-y-0.5"
            >
              <div className="font-display text-xs font-bold text-slate-950">{preset.label}</div>
              <div className="text-[11px] text-slate-500 leading-snug">{preset.description}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Category-grouped Individual Checkboxes */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-800">
            Ateliers intégrés à la séance ({currentList.length} / {SCHOOL_MODULES.length})
          </span>
          <span className="text-[11px] text-slate-500">Coche ou décoche librement</span>
        </div>

        {CATEGORIES_ORDER.map((cat) => {
          const mods = SCHOOL_MODULES.filter((m) => m.category === cat);
          return (
            <div key={cat} className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                {SCHOOL_CATEGORY_LABELS[cat]}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {mods.map((mod) => {
                  const checked = currentList.includes(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => toggleModuleInList(currentList, setList, mod.id)}
                      className={`text-left px-3 py-2 rounded-xl border transition-colors flex items-start gap-2.5 cursor-pointer ${
                        checked
                          ? 'bg-sky-50/80 border-sky-400 text-slate-950'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          checked
                            ? 'bg-sky-700 border-sky-700 text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-bold leading-snug">
                          {mod.number}. {mod.title}
                        </span>
                        <span className="block text-[11px] text-slate-500 leading-tight mt-0.5">
                          {mod.competency} · {mod.durationLabel}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Include Quiz Checkbox */}
        <button
          type="button"
          onClick={() => setQuizChecked(!quizChecked)}
          className={`w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer ${
            quizChecked
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <span
              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                quizChecked ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300'
              }`}
            >
              {quizChecked && <Check className="w-3 h-3" aria-hidden="true" />}
            </span>
            <span className="text-xs font-bold">
              Inclure le Quiz sécurité (6 questions · note minimale 5/6)
            </span>
          </span>
          <span className="text-[11px] font-semibold">
            {quizChecked ? 'Inclus' : 'Optionnel'}
          </span>
        </button>
      </div>
    </div>
  );

  // ==================== HOST DASHBOARD VIEW ====================
  const renderHostDashboard = () => {
    if (!activeSession) return null;
    const isCloud = activeSession.source === 'cloud';
    const sessionModules =
      activeSession.selectedModules && activeSession.selectedModules.length > 0
        ? SCHOOL_MODULES.filter((m) => activeSession.selectedModules.includes(m.id))
        : SCHOOL_MODULES;
    const sessionIncludeQuiz = activeSession.includeQuiz !== false;
    const hasFinalCourse = sessionModules.some((m) => m.id === 'final_course');
    const isOpen = activeSession.isOpen !== false;

    const totalStudents = activeSession.students.length;
    const readyCount = activeSession.students.filter(
      (st) =>
        computeSchoolPrepStatus(
          st.completedModules,
          st.bestQuizScore,
          sessionModules.map((m) => m.id),
          sessionIncludeQuiz,
        ).isReadyForBeach,
    ).length;

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          {isCloud ? (
            <button
              type="button"
              onClick={onBackToCloudStageList}
              className="min-h-[36px] px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Toutes mes séances
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800">
              <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Séance en direct (12h)
            </span>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {isCloud && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditGroupName(activeSession.groupName);
                    setEditScheduledDate(activeSession.scheduledDate || '');
                    setEditModules(sessionModules.map((m) => m.id));
                    setEditIncludeQuiz(sessionIncludeQuiz);
                    setEditNote(activeSession.instructorNote || '');
                    setEditAllowGuestTracking(Boolean(activeSession.allowGuestTracking));
                    setEditingProgram((v) => !v);
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {editingProgram ? 'Fermer l’éditeur' : 'Modifier'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDuplicateStageToBuilder({
                      clubName: activeSession.clubName,
                      groupName: activeSession.groupName,
                      instructorName: activeSession.instructorName,
                      selectedModules: sessionModules.map((m) => m.id),
                      includeQuiz: sessionIncludeQuiz,
                      instructorNote: activeSession.instructorNote,
                      allowGuestTracking: activeSession.allowGuestTracking,
                    })
                  }
                  className="min-h-[38px] px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Dupliquer
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateCloudStageProgram(activeSession.code, {
                      allowGuestTracking: !activeSession.allowGuestTracking,
                    })
                  }
                  title="Autoriser les groupes scolaires à remonter leurs résultats avec leur seul prénom, sans compte Google"
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    activeSession.allowGuestTracking
                      ? 'bg-sky-50 border-sky-300 text-sky-900 hover:bg-sky-100'
                      : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {activeSession.allowGuestTracking
                    ? 'Accès scolaires sans Google : Activé'
                    : 'Accès scolaires : Google requis'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void onUpdateCloudStageProgram(activeSession.code, { isOpen: !isOpen })
                  }
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    isOpen
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  {isOpen ? 'Inscriptions ouvertes' : 'Inscriptions fermées'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Inline Program Editor for existing cloud stage */}
        {editingProgram && isCloud && (
          <div className="p-4 rounded-2xl bg-white border border-sky-300 space-y-4 shadow-sm">
            <div className="font-display text-sm font-bold text-slate-950">
              Modifier la séance « {activeSession.groupName} »
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Nom du groupe / classe</span>
                <input
                  type="text"
                  maxLength={42}
                  value={editGroupName}
                  onChange={(e) => setEditGroupName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-300 focus:border-sky-700 focus:outline-none text-sm font-semibold text-slate-950"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  Date / heure sur plage (optionnel)
                </span>
                <input
                  type="text"
                  maxLength={24}
                  value={editScheduledDate}
                  onChange={(e) => setEditScheduledDate(e.target.value)}
                  placeholder="Ex. Samedi 16 mai · 10h"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-300 focus:border-sky-700 focus:outline-none text-sm font-medium text-slate-950"
                />
              </label>
            </div>
            {renderModulePickerGrid(editModules, setEditModules, editIncludeQuiz, setEditIncludeQuiz)}
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                Mot d’accueil pour les élèves (optionnel)
              </span>
              <input
                type="text"
                maxLength={180}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="Ex. Pensez au coupe-vent, RDV parking Lestrevet à 9h45."
                className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-300 focus:border-sky-700 focus:outline-none text-xs font-medium text-slate-950"
              />
            </label>
            <button
              type="button"
              onClick={() => setEditAllowGuestTracking((v) => !v)}
              className={`w-full text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer ${
                editAllowGuestTracking
                  ? 'bg-sky-50 border-sky-300 text-sky-950'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                    editAllowGuestTracking
                      ? 'bg-sky-700 border-sky-700 text-white'
                      : 'bg-white border-slate-300'
                  }`}
                >
                  {editAllowGuestTracking && <Check className="w-3 h-3" aria-hidden="true" />}
                </span>
                <span className="text-xs font-bold">
                  Suivi élèves sans compte Google (groupes scolaires / tablettes)
                </span>
              </span>
              <span className="text-[11px] font-semibold">
                {editAllowGuestTracking ? 'Activé' : 'Google requis'}
              </span>
            </button>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProgram(false)}
                className="min-h-[38px] px-4 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={savingProgram || editModules.length === 0 || !editGroupName.trim()}
                onClick={() => void handleSaveEditedProgram()}
                className="min-h-[38px] px-4 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {savingProgram ? 'Enregistrement…' : 'Enregistrer les modifications'}
              </button>
            </div>
          </div>
        )}

        {/* Header Strip: Code, QR Preview & Share Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-4 items-stretch pb-5 border-b border-slate-200">
          <div className="space-y-3">
            <div className="space-y-0.5">
              <div className="text-xs font-medium text-slate-500">
                {activeSession.clubName} · Moniteur : {activeSession.instructorName}
                {activeSession.scheduledDate ? ` · ${activeSession.scheduledDate}` : ''}
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950">
                {activeSession.groupName}
              </h3>
              <div className="text-xs text-slate-600">
                Programme : <strong>{sessionModules.length} ateliers</strong>
                {sessionIncludeQuiz ? ' + Quiz sécurité' : ' (sans quiz)'}
                {activeSession.instructorNote ? ` · « ${activeSession.instructorNote} »` : ''}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
              <span>
                Code séance :{' '}
                <strong className="font-mono-tabular text-base font-extrabold tracking-[0.12em] text-sky-800">
                  {activeSession.code}
                </strong>
              </span>
              <span>
                Inscrits : <strong className="font-mono-tabular text-slate-950">{totalStudents}</strong>
              </span>
              <span>
                Prêts pour la plage :{' '}
                <strong className="font-mono-tabular text-emerald-700">
                  {readyCount}/{totalStudents}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyLink}
                className="min-h-[40px] px-3.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Lien permanent copié !
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Copier le lien à envoyer aux élèves
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setQrFullscreen(true)}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Projector className="w-4 h-4 shrink-0" aria-hidden="true" />
                Mode Projecteur Club-House
              </button>

              <button
                type="button"
                onClick={() => setShowPrintableReport(true)}
                className="min-h-[40px] px-3.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
                Bilan imprimable / PDF
              </button>

              <button
                type="button"
                onClick={() => downloadStageSessionCsv(activeSession)}
                disabled={totalStudents === 0}
                className="min-h-[40px] px-3.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-45 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                Export CSV
              </button>

              {!confirmDeleteActiveHost ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteActiveHost(true)}
                  className="min-h-[40px] px-3 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {isCloud ? 'Supprimer la séance' : 'Fermer la séance'}
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-300 rounded-xl px-2.5 py-1 text-xs">
                  <span className="font-bold text-rose-900">
                    {isCloud ? 'Supprimer définitivement ?' : 'Fermer cette séance ?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteActiveHost(false)}
                    className="min-h-[32px] px-2.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                  >
                    Non
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteActiveHost(false);
                      if (isCloud) {
                        void onDeleteCloudStage(activeSession.code);
                      } else {
                        onCloseStage();
                      }
                    }}
                    className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                  >
                    Oui
                  </button>
                </div>
              )}
            </div>
          </div>

          {qrDataUrl && (
            <div className="flex flex-row lg:flex-col items-center gap-3 bg-white border border-slate-200 rounded-2xl p-3 shrink-0">
              <img
                src={qrDataUrl}
                alt={`QR Code pour rejoindre la séance ${activeSession.code}`}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-lg"
              />
              <button
                type="button"
                onClick={() => setQrFullscreen(true)}
                className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Afficher en grand
              </button>
            </div>
          )}
        </div>

        {/* Live Directive Pusher (filtered to this session's selected modules) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-display font-bold text-slate-900">
              Consigne en direct sur les téléphones des élèves
            </span>
            <span className="text-slate-500">
              {activeSession.activeDirective ? 'Atelier ciblé actif' : 'Rythme libre'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSetDirective(null)}
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                activeSession.activeDirective === null
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Rythme libre
            </button>
            {sessionModules.map((mod) => {
              const active = activeSession.activeDirective === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onSetDirective(mod.id)}
                  className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-sky-700 border-sky-700 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {mod.number}. {mod.shortTitle}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Students Table */}
        <div className="space-y-2">
          <div className="text-xs font-display font-bold text-slate-900">
            Suivi de préparation des élèves ({totalStudents})
          </div>

          {totalStudents === 0 ? (
            <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-white space-y-2">
              <QrCode className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
              <div className="font-display text-sm font-bold text-slate-900">
                En attente des premiers élèves…
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Envoie le lien permanent par e-mail ou WhatsApp (ou fais scanner le QR Code avec le
                code <strong className="font-mono-tabular text-slate-800">{activeSession.code}</strong>
                ). Chaque élève verra exactement les {sessionModules.length} ateliers que tu as choisis.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile-First Daylight Student Cards (zero horizontal scrolling on the beach) */}
              <div className="md:hidden space-y-2.5">
                {activeSession.students.map((st) => {
                  const prep = computeSchoolPrepStatus(
                    st.completedModules,
                    st.bestQuizScore,
                    sessionModules.map((m) => m.id),
                    sessionIncludeQuiz,
                  );
                  const confirmingThis = confirmRemoveStudentId === st.id;
                  return (
                    <div
                      key={st.id}
                      className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-display text-sm font-bold text-slate-950 truncate">
                            {st.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {st.connected ? 'En ligne' : `Vu ${formatLastSeen(st.lastSeenMs)}`} ·{' '}
                            {formatActivityLabel(st.currentActivity)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-bold" style={{ color: prep.sealHex }}>
                            {prep.shortStatus}
                          </div>
                          <div className="font-mono-tabular text-xs font-bold text-slate-800">
                            {prep.overallPercent}%
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {sessionModules.map((mod) => {
                          const ok = st.completedModules[mod.id];
                          return (
                            <span
                              key={mod.id}
                              title={`${mod.number}. ${mod.title} : ${ok ? 'Validé' : 'À faire'}`}
                              className={`w-6 h-6 rounded-md font-mono-tabular text-[10px] font-bold flex items-center justify-center ${
                                ok ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              {mod.number}
                            </span>
                          );
                        })}
                      </div>

                      {(sessionIncludeQuiz || hasFinalCourse) && (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1 border-t border-slate-100">
                          {sessionIncludeQuiz && (
                            <span>
                              Quiz :{' '}
                              <strong className="font-mono-tabular text-slate-950">
                                {st.bestQuizScore !== null
                                  ? `${st.bestQuizScore}/${SCHOOL_QUIZ_QUESTIONS.length}`
                                  : '—'}
                              </strong>
                            </span>
                          )}
                          {hasFinalCourse && (
                            <span>
                              3 bouées :{' '}
                              <strong className="font-mono-tabular text-slate-950">
                                {formatSchoolDurationSec(st.bestFinalCourseSec)}
                              </strong>
                            </span>
                          )}
                        </div>
                      )}

                      {confirmingThis ? (
                        <div className="pt-2 border-t border-rose-100 flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-rose-800">
                            Retirer {st.name} ?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveStudentId(null)}
                              className="min-h-[36px] px-3 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmRemoveStudentId(null);
                                onRemoveStudent(st.id);
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                            >
                              Retirer
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              downloadClubDiplomaPng({
                                studentName: st.name,
                                clubName: activeSession.clubName,
                                groupName: activeSession.groupName,
                                instructorName: activeSession.instructorName,
                                completedModules: st.completedModules,
                                selectedModules: sessionModules.map((m) => m.id),
                                includeQuiz: sessionIncludeQuiz,
                                bestQuizScore: st.bestQuizScore,
                                bestFinalCourseSec: st.bestFinalCourseSec,
                              })
                            }
                            className="flex-1 min-h-[40px] px-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            Attestation PNG
                          </button>
                          <button
                            type="button"
                            title={`Retirer ${st.name} de la liste`}
                            onClick={() => setConfirmRemoveStudentId(st.id)}
                            className="min-h-[40px] w-10 rounded-xl border border-slate-200 hover:bg-rose-50 text-slate-400 hover:text-rose-700 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop / Tablet Full Tracking Table */}
              <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-3">Élève</th>
                      <th className="py-2.5 px-3">Activité</th>
                      <th className="py-2.5 px-3">Ateliers ({sessionModules.length})</th>
                      {sessionIncludeQuiz && <th className="py-2.5 px-3 text-right">Quiz</th>}
                      {hasFinalCourse && <th className="py-2.5 px-3 text-right">3 bouées</th>}
                      <th className="py-2.5 px-3">Préparation</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeSession.students.map((st) => {
                      const prep = computeSchoolPrepStatus(
                        st.completedModules,
                        st.bestQuizScore,
                        sessionModules.map((m) => m.id),
                        sessionIncludeQuiz,
                      );
                      const confirmingThis = confirmRemoveStudentId === st.id;
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/60">
                          <td className="py-2.5 px-3">
                            <div className="font-display font-bold text-slate-950">{st.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {st.connected ? 'En ligne' : `Vu ${formatLastSeen(st.lastSeenMs)}`}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                            {formatActivityLabel(st.currentActivity)}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap items-center gap-1 max-w-[260px]">
                              {sessionModules.map((mod) => {
                                const ok = st.completedModules[mod.id];
                                return (
                                  <span
                                    key={mod.id}
                                    title={`${mod.number}. ${mod.title} : ${ok ? 'Validé' : 'À faire'}`}
                                    className={`w-6 h-6 rounded-md font-mono-tabular text-[10px] font-bold flex items-center justify-center ${
                                      ok
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-100 text-slate-400'
                                    }`}
                                  >
                                    {mod.number}
                                  </span>
                                );
                              })}
                            </div>
                          </td>
                          {sessionIncludeQuiz && (
                            <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                              {st.bestQuizScore !== null
                                ? `${st.bestQuizScore}/${SCHOOL_QUIZ_QUESTIONS.length}`
                                : '—'}
                            </td>
                          )}
                          {hasFinalCourse && (
                            <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-slate-800 whitespace-nowrap">
                              {formatSchoolDurationSec(st.bestFinalCourseSec)}
                            </td>
                          )}
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-bold" style={{ color: prep.sealHex }}>
                              {prep.shortStatus}
                            </span>
                            <span className="text-slate-400 font-mono-tabular ml-1.5">
                              {prep.overallPercent}%
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {confirmingThis ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveStudentId(null)}
                                  className="min-h-[32px] px-2.5 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                                >
                                  Non
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmRemoveStudentId(null);
                                    onRemoveStudent(st.id);
                                  }}
                                  className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                                >
                                  Retirer
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  title={`Télécharger l’attestation PNG de ${st.name}`}
                                  onClick={() =>
                                    downloadClubDiplomaPng({
                                      studentName: st.name,
                                      clubName: activeSession.clubName,
                                      groupName: activeSession.groupName,
                                      instructorName: activeSession.instructorName,
                                      completedModules: st.completedModules,
                                      selectedModules: sessionModules.map((m) => m.id),
                                      includeQuiz: sessionIncludeQuiz,
                                      bestQuizScore: st.bestQuizScore,
                                      bestFinalCourseSec: st.bestFinalCourseSec,
                                    })
                                  }
                                  className="min-h-[34px] px-2.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  Attestation
                                </button>
                                <button
                                  type="button"
                                  title={`Retirer ${st.name} de la liste`}
                                  onClick={() => setConfirmRemoveStudentId(st.id)}
                                  className="min-h-[34px] w-8 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-700 inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Fullscreen Club-House Projector Overlay */}
        {qrFullscreen && (
          <StageProjectorOverlay
            snapshot={activeSession}
            shareUrl={shareUrl}
            onClose={() => setQrFullscreen(false)}
          />
        )}

        {/* Printable A4 / PDF Session Report */}
        {showPrintableReport && (
          <StagePrintableReport
            snapshot={activeSession}
            onClose={() => setShowPrintableReport(false)}
          />
        )}
      </div>
    );
  };

  // ==================== STUDENT CONNECTED VIEW ====================
  const renderStudentConnected = () => {
    if (!activeSession) return null;
    const sessionModules =
      activeSession.selectedModules && activeSession.selectedModules.length > 0
        ? SCHOOL_MODULES.filter((m) => activeSession.selectedModules.includes(m.id))
        : SCHOOL_MODULES;
    const sessionIncludeQuiz = activeSession.includeQuiz !== false;
    const directiveMod = activeSession.activeDirective
      ? SCHOOL_MODULES.find((m) => m.id === activeSession.activeDirective) ?? null
      : null;
    const myPrep = computeSchoolPrepStatus(
      schoolProgress.completedModules,
      schoolProgress.bestQuizScore,
      sessionModules.map((m) => m.id),
      sessionIncludeQuiz,
    );
    const isCloud = activeSession.source === 'cloud';

    return (
      <div className="space-y-5 max-w-lg mx-auto">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-emerald-700">
            {isCloud
              ? `Préparation enregistrée · Code ${activeSession.code}`
              : `Connecté en direct · Code ${activeSession.code}`}
          </div>
          <h3 className="font-display text-xl font-bold text-slate-950">
            {activeSession.groupName}
          </h3>
          <div className="text-xs text-slate-600">
            {activeSession.clubName} · Moniteur : {activeSession.instructorName}
            {activeSession.scheduledDate ? ` · ${activeSession.scheduledDate}` : ''}
          </div>
        </div>

        {activeSession.instructorNote && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 leading-relaxed">
            <div className="font-bold text-amber-900 mb-0.5">
              Message de {activeSession.instructorName}
            </div>
            {activeSession.instructorNote}
          </div>
        )}

        <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Élève</span>
            <span className="font-bold text-slate-950">
              {schoolProgress.studentName.trim() || 'Élève'}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Programme prévu</span>
            <span className="font-semibold text-slate-800">
              {sessionModules.length} ateliers{sessionIncludeQuiz ? ' + Quiz' : ''}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Avancement</span>
            <span className="font-bold" style={{ color: myPrep.sealHex }}>
              {myPrep.statusLabel}
            </span>
          </div>
          {isCloud && (
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span
                className={
                  firebaseUser || activeSession.allowGuestTracking
                    ? 'text-emerald-700 font-semibold'
                    : 'text-slate-600'
                }
              >
                {firebaseUser
                  ? 'Résultats synchronisés automatiquement avec le moniteur (multi-appareils).'
                  : activeSession.allowGuestTracking
                    ? `Suivi automatique activé · Tes résultats remontent directement chez ${activeSession.instructorName} sans compte Google.`
                    : 'Mode sans compte (tablette / classe) · Montre ton Carnet PNG au moniteur ou connecte Google pour synchroniser.'}
              </span>
              {!firebaseUser && (
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  className="text-sky-700 hover:underline font-bold cursor-pointer whitespace-nowrap"
                >
                  Synchroniser (Google)
                </button>
              )}
            </div>
          )}
        </div>

        {directiveMod && (
          <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 space-y-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-sky-800">Consigne du moniteur</div>
              <div className="font-display text-base font-bold text-slate-950">
                {directiveMod.number}. {directiveMod.title}
              </div>
              <p className="text-xs text-slate-600">{directiveMod.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onLaunchModule(directiveMod.id);
              }}
              className="w-full min-h-[44px] rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-white shrink-0" aria-hidden="true" />
              Lancer cet atelier maintenant
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onLeaveStage}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Quitter la séance
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            Voir mon programme ({myPrep.completedCount}/{myPrep.totalModules})
          </button>
        </div>
      </div>
    );
  };

  // ==================== PUBLIC STUDENT JOIN VIEW ====================
  const renderStudentJoinForm = () => (
    <form onSubmit={handleJoinCloudOrLive} className="space-y-4 max-w-lg mx-auto">
      <p className="text-xs text-slate-600 leading-relaxed">
        Saisis le code reçu avant ta séance sur la plage (ou scanne le QR Code de Jérôme) pour
        accéder au programme d’ateliers préparé pour ton groupe.
      </p>

      <label className="block space-y-1">
        <span className="text-xs font-semibold text-slate-700">Code de séance</span>
        <input
          type="text"
          required
          maxLength={8}
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          placeholder="Ex. K7M4P2"
          className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-slate-300 focus:border-sky-700 focus:outline-none font-mono-tabular text-lg font-bold tracking-[0.16em] uppercase text-slate-950 placeholder:text-slate-400 placeholder:tracking-normal placeholder:font-sans placeholder:text-sm"
        />
      </label>

      {lookedUpStage && (
        <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 space-y-1">
          <div className="text-[11px] font-bold text-sky-800 flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Séance trouvée · {lookedUpStage.clubName}
          </div>
          <div className="font-display text-sm font-bold text-slate-950">
            {lookedUpStage.groupName}
          </div>
          <div className="text-xs text-slate-600">
            Moniteur : {lookedUpStage.instructorName}
            {lookedUpStage.scheduledDate ? ` · ${lookedUpStage.scheduledDate}` : ''} ·{' '}
            <strong>{lookedUpStage.selectedModules.length} ateliers</strong>
            {lookedUpStage.includeQuiz ? ' + Quiz' : ''}
          </div>
          {lookedUpStage.instructorNote && (
            <p className="text-xs text-slate-700 pt-1 border-t border-sky-200/70 italic">
              « {lookedUpStage.instructorNote} »
            </p>
          )}
        </div>
      )}

      <label className="block space-y-1">
        <span className="text-xs font-semibold text-slate-700">Prénom de l’élève</span>
        <input
          type="text"
          required
          maxLength={28}
          value={studentName}
          onChange={(e) => setStudentName(e.target.value)}
          placeholder="Ex. Camille, Léo, Maëlle…"
          className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border border-slate-300 focus:border-sky-700 focus:outline-none text-sm font-semibold text-slate-950 placeholder:text-slate-400"
        />
        <span className="block text-[11px] text-slate-500">
          Utilise uniquement ton prénom (ou prénom + initiale), sans nom de famille.
        </span>
      </label>

      <button
        type="submit"
        disabled={submitting || lookingUpStage}
        className="w-full min-h-[48px] rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
      >
        {lookedUpStage && !firebaseUser && lookedUpStage.allowGuestTracking ? (
          <>
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            Rejoindre la séance (sans compte · suivi activé)
          </>
        ) : lookedUpStage && !firebaseUser ? (
          <>
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            Continuer avec Google &amp; enregistrer ma préparation
          </>
        ) : (
          <>
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            Rejoindre la séance
          </>
        )}
      </button>

      {lookedUpStage && !firebaseUser && lookedUpStage.allowGuestTracking && (
        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              onClearError();
              setSubmitting(true);
              try {
                await onGoogleSignIn();
                await onJoinCloudStageAsStudent({
                  stage: lookedUpStage,
                  name: studentName.trim() || 'Élève',
                });
              } finally {
                setSubmitting(false);
              }
            }}
            className="w-full min-h-[42px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
            Ou connecter Google (retrouver sa progression sur un autre appareil)
          </button>
          <p className="text-[11px] text-center text-slate-500 leading-relaxed">
            <strong>Accès scolaire activé</strong> : ton prénom suffit, ta progression apparaît
            immédiatement dans le tableau de {lookedUpStage.instructorName}.
          </p>
        </div>
      )}

      {lookedUpStage && !firebaseUser && !lookedUpStage.allowGuestTracking && (
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              onClearError();
              onJoinCloudStageAsGuest({
                stage: lookedUpStage,
                name: studentName.trim() || 'Élève',
              });
            }}
            className="w-full min-h-[46px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-900 font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Users className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
            Rejoindre ce programme sans compte (élève / tablette)
          </button>
          <p className="text-[11px] text-center text-slate-500 leading-relaxed">
            <strong>Avec Google</strong> : ta progression remonte automatiquement dans le tableau de{' '}
            {lookedUpStage.instructorName}. <strong>Sans compte</strong> : tu accèdes aussitôt au
            programme complet et aux consignes en direct, puis tu présentes ton attestation PNG sur
            la plage.
          </p>
        </div>
      )}
    </form>
  );

  // ==================== ADMIN / MONITEUR PORTAL ====================
  const renderAdminPortal = () => {
    // 1. Not signed in yet
    if (!firebaseUser) {
      return (
        <div className="max-w-md mx-auto py-4 space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-slate-950">
              Espace Moniteur / Admin CVBM
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Connecte-toi avec ton compte Google autorisé pour programmer des séances sur mesure
              (choix des exercices parmi les 13 ateliers), envoyer les liens aux élèves et suivre
              leur préparation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onGoogleSignIn()}
            className="w-full min-h-[46px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
            Connexion Moniteur (Google)
          </button>
        </div>
      );
    }

    // 2. Checking instructor authorization
    if (checkingInstructorAccess) {
      return (
        <div className="py-10 text-center text-xs text-slate-500">
          Vérification de l’accès moniteur…
        </div>
      );
    }

    // 3. Signed in, but NOT in authorized instructors list
    if (!isAuthorizedInstructor) {
      return (
        <div className="max-w-md mx-auto py-4 space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-lg font-bold text-slate-950">
              Accès réservé aux moniteurs autorisés
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Le compte <strong className="text-slate-900">{firebaseUser.email}</strong> n’est pas
              encore enregistré dans l’équipe pédagogique CVBM. Demande à l’administrateur du club
              d’ajouter cette adresse dans l’onglet <strong>Moniteurs</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setAccessTab('student')}
              className="min-h-[40px] px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
            >
              Accès Élève (rejoindre un code)
            </button>
            <button
              type="button"
              onClick={() => void onGoogleSignOut()}
              className="min-h-[40px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Changer de compte Google
            </button>
          </div>
        </div>
      );
    }

    // 4. AUTHORIZED ADMIN / MONITEUR PORTAL
    return (
      <div className="space-y-5">
        {/* Admin Identity & Sub-Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2 text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span className="font-bold text-slate-900">
              {firebaseUser.displayName || firebaseUser.email}
            </span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="text-emerald-700 font-semibold">Moniteur autorisé</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyAdminLink}
              className="min-h-[34px] px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedAdminUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  Lien Admin copié
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Lien direct Admin
                </>
              )}
            </button>
          </div>
        </div>

        {/* 4 Admin Sub-Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-200/80 rounded-xl">
          <button
            type="button"
            onClick={() => setAdminSubTab('sessions')}
            className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              adminSubTab === 'sessions'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Séances ({cloudStages.length})
          </button>
          <button
            type="button"
            onClick={() => setAdminSubTab('builder')}
            className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer flex items-center justify-center gap-1 ${
              adminSubTab === 'builder'
                ? 'bg-sky-700 text-white shadow-sm'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Programmer
          </button>
          <button
            type="button"
            onClick={() => setAdminSubTab('voices')}
            className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer flex items-center justify-center gap-1 ${
              adminSubTab === 'voices'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <Mic className="w-3.5 h-3.5 shrink-0 text-rose-600" aria-hidden="true" />
            Voix ({Object.keys(voiceClips).length})
          </button>
          <button
            type="button"
            onClick={() => setAdminSubTab('instructors')}
            className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              adminSubTab === 'instructors'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Moniteurs (
            {instructorsList.filter((inst) => !isBootstrappedAdminEmail(inst.email)).length +
              BOOTSTRAPPED_ADMIN_ENTRIES.length}
            )
          </button>
        </div>

        {/* SUB-TAB A: SAVED SESSIONS LIST */}
        {adminSubTab === 'sessions' && (
          <div className="space-y-3">
            {loadingCloudStages ? (
              <div className="text-xs text-slate-500 py-6 text-center">
                Chargement de tes séances programmées…
              </div>
            ) : cloudStages.length > 0 ? (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl bg-white overflow-hidden">
                {cloudStages.map((st) => {
                  const confirmingDelete = confirmDeleteStageCode === st.code;
                  return (
                    <div
                      key={st.code}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-display text-sm font-bold text-slate-950 truncate">
                          {st.groupName}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono-tabular font-bold text-sky-800">{st.code}</span>
                          {st.scheduledDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{st.scheduledDate}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>
                            {st.selectedModules.length} ateliers{st.includeQuiz ? ' + Quiz' : ''}
                          </span>
                          {typeof st.studentCount === 'number' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular font-semibold text-slate-700">
                                {st.studentCount} élève{st.studentCount > 1 ? 's' : ''}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              st.isOpen
                                ? 'text-emerald-700 font-semibold'
                                : 'text-amber-700 font-semibold'
                            }
                          >
                            {st.isOpen ? 'Ouverte' : 'Fermée'}
                          </span>
                        </div>
                      </div>
                      {confirmingDelete ? (
                        <div className="inline-flex items-center gap-1.5 shrink-0 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1 text-xs">
                          <span className="font-bold text-rose-900">Supprimer ?</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStageCode(null)}
                            className="min-h-[32px] px-2.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                          >
                            Non
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteStageCode(null);
                              void onDeleteCloudStage(st.code);
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                          >
                            Oui
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenCloudStageAsHost(st.code)}
                            className="min-h-[38px] px-3.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Ouvrir &amp; suivre
                          </button>
                          <button
                            type="button"
                            title={`Dupliquer « ${st.groupName} » pour un autre groupe`}
                            onClick={() => handleDuplicateStageToBuilder(st)}
                            className="min-h-[38px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="hidden sm:inline">Dupliquer</span>
                          </button>
                          <button
                            type="button"
                            title={`Supprimer ${st.groupName}`}
                            onClick={() => setConfirmDeleteStageCode(st.code)}
                            className="min-h-[38px] w-9 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-700 inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-300 bg-white space-y-3">
                <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
                <div className="font-display text-sm font-bold text-slate-900">
                  Aucune séance programmée pour le moment
                </div>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Clique sur « Programmer » pour composer un programme sur mesure parmi les 13
                  ateliers et obtenir un lien à envoyer aux élèves.
                </p>
                <button
                  type="button"
                  onClick={() => setAdminSubTab('builder')}
                  className="min-h-[42px] px-5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Programmer ma première séance
                </button>
              </div>
            )}
          </div>
        )}

        {/* SUB-TAB B: CUSTOM SESSION BUILDER */}
        {adminSubTab === 'builder' && (
          <form onSubmit={handleCreateCloud} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Groupe / Classe</span>
                <input
                  type="text"
                  required
                  maxLength={42}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Ex. Collège Crozon · Matin"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-300 focus:border-sky-700 focus:outline-none text-sm font-semibold text-slate-950 placeholder:text-slate-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Nom du moniteur</span>
                <input
                  type="text"
                  maxLength={32}
                  value={instructorName}
                  onChange={(e) => setInstructorName(e.target.value)}
                  placeholder="Ex. Jérôme"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-300 focus:border-sky-700 focus:outline-none text-sm font-semibold text-slate-950 placeholder:text-slate-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  Date / heure sur plage (optionnel)
                </span>
                <input
                  type="text"
                  maxLength={24}
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  placeholder="Ex. Samedi 16 mai · 10h"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-300 focus:border-sky-700 focus:outline-none text-sm font-medium text-slate-950 placeholder:text-slate-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Club / École</span>
                <input
                  type="text"
                  required
                  maxLength={52}
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-300 focus:border-sky-700 focus:outline-none text-xs font-semibold text-slate-950"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                Mot d’accueil / consigne pratique pour les élèves (optionnel)
              </span>
              <input
                type="text"
                maxLength={180}
                value={instructorNote}
                onChange={(e) => setInstructorNote(e.target.value)}
                placeholder="Ex. Pensez au coupe-vent et chaussures fermées, RDV parking Lestrevet à 9h45."
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-300 focus:border-sky-700 focus:outline-none text-xs font-medium text-slate-950 placeholder:text-slate-400"
              />
            </label>

            {renderModulePickerGrid(selectedModules, setSelectedModules, includeQuiz, setIncludeQuiz)}

            {/* School-group zero-friction tracking option */}
            <button
              type="button"
              onClick={() => setAllowGuestTracking((v) => !v)}
              className={`w-full text-left px-3.5 py-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer ${
                allowGuestTracking
                  ? 'bg-sky-50 border-sky-300 text-sky-950'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <span className="flex items-start gap-2.5">
                <span
                  className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                    allowGuestTracking
                      ? 'bg-sky-700 border-sky-700 text-white'
                      : 'border-slate-300'
                  }`}
                >
                  {allowGuestTracking && <Check className="w-3 h-3" aria-hidden="true" />}
                </span>
                <span>
                  <span className="block text-xs font-bold">
                    Suivi élèves sans compte Google (groupes scolaires &amp; tablettes)
                  </span>
                  <span className="block text-[11px] text-slate-600 mt-0.5">
                    Les élèves saisissent uniquement leur prénom + le code et apparaissent aussitôt dans ton tableau.
                  </span>
                </span>
              </span>
              <span className="text-[11px] font-semibold shrink-0">
                {allowGuestTracking ? 'Activé' : 'Google requis'}
              </span>
            </button>

            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <button
                type="submit"
                disabled={submitting || selectedModules.length === 0}
                className="w-full min-h-[48px] rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Cloud className="w-4 h-4 shrink-0" aria-hidden="true" />
                {submitting
                  ? 'Création de la séance…'
                  : `Créer la séance (${selectedModules.length} ateliers) & générer le lien`}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() =>
                    onCreateLiveStage({
                      clubName: clubName.trim() || DEFAULT_SCHOOL_CLUB_NAME,
                      groupName: groupName.trim() || 'Séance École',
                      instructorName: instructorName.trim() || 'Jérôme',
                      scheduledDate: scheduledDate.trim(),
                      selectedModules,
                      includeQuiz,
                      instructorNote: instructorNote.trim(),
                    })
                  }
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 underline underline-offset-2 cursor-pointer"
                >
                  Ou ouvrir une séance rapide en direct sans compte élève (12h)
                </button>
              </div>
            </div>
          </form>
        )}

        {/* SUB-TAB C: INSTRUCTOR VOICE RECORDINGS STUDIO */}
        {adminSubTab === 'voices' && (
          <InstructorVoiceStudio
            voiceClips={voiceClips}
            instructorName={
              instructorName.trim() || firebaseUser?.displayName?.split(' ')[0] || 'Jérôme'
            }
            onSaveVoiceClip={onSaveVoiceClip}
            onDeleteVoiceClip={onDeleteVoiceClip}
          />
        )}

        {/* SUB-TAB D: AUTHORIZED INSTRUCTORS MANAGEMENT */}
        {adminSubTab === 'instructors' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Seules les adresses Google listées ici peuvent accéder à l’<strong>Espace Moniteur</strong>,
              programmer des séances personnalisées et consulter les résultats des élèves.
            </p>

            <form
              onSubmit={handleAddInstructorSubmit}
              className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3"
            >
              <div className="font-display text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
                Autoriser un nouveau moniteur (ex. Jérôme)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-2">
                <input
                  type="text"
                  maxLength={36}
                  value={newInstrName}
                  onChange={(e) => setNewInstrName(e.target.value)}
                  placeholder="Nom (ex. Jérôme)"
                  className="min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-300 focus:border-sky-700 focus:outline-none text-xs font-semibold text-slate-950"
                />
                <input
                  type="email"
                  required
                  maxLength={128}
                  value={newInstrEmail}
                  onChange={(e) => setNewInstrEmail(e.target.value)}
                  placeholder="adresse.google@gmail.com"
                  className="min-h-[42px] px-3 rounded-xl bg-slate-50 border border-slate-300 focus:border-sky-700 focus:outline-none text-xs font-medium text-slate-950"
                />
                <button
                  type="submit"
                  disabled={instrBusy}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {instrBusy ? 'Ajout…' : 'Autoriser'}
                </button>
              </div>
              {instrFeedback && (
                <div className="text-xs font-semibold text-sky-800">{instrFeedback}</div>
              )}
            </form>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl bg-white overflow-hidden">
              {BOOTSTRAPPED_ADMIN_ENTRIES.map((admin) => (
                <div
                  key={admin.email}
                  className="px-4 py-3 flex items-center justify-between gap-3 bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-950 truncate">{admin.label}</div>
                    <div className="text-[11px] font-mono-tabular text-slate-600 truncate">
                      {admin.email}
                    </div>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 shrink-0">Permanent</span>
                </div>
              ))}

              {loadingInstructors ? (
                <div className="px-4 py-4 text-xs text-slate-500">Chargement…</div>
              ) : (
                instructorsList
                  .filter((inst) => !isBootstrappedAdminEmail(inst.email))
                  .map((inst) => {
                    const confirmingInstr = confirmRemoveInstrEmail === inst.email;
                    return (
                      <div
                        key={inst.email}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-950 truncate">
                            {inst.displayName}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-slate-500 truncate">
                            {inst.email}
                          </div>
                        </div>
                        {confirmingInstr ? (
                          <div className="inline-flex items-center gap-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveInstrEmail(null)}
                              className="min-h-[32px] px-2.5 rounded-lg bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmRemoveInstrEmail(null);
                                void onRemoveInstructor(inst.email);
                              }}
                              className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                            >
                              Confirmer
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveInstrEmail(inst.email)}
                            title={`Retirer l’accès de ${inst.email}`}
                            className="min-h-[34px] px-2.5 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Retirer
                          </button>
                        )}
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ==================== TOP-LEVEL TWO-ACCESS SHELL ====================
  const isHostView = stageState.role === 'host' && Boolean(activeSession);
  const isStudentView = stageState.role === 'student' && Boolean(activeSession);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Accès Séance Élève et Espace Moniteur Admin"
    >
      <div
        className={`w-full bg-[#f8fafc] text-slate-900 rounded-2xl border border-slate-900/12 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] ${
          isHostView || accessTab === 'admin' ? 'max-w-5xl' : 'max-w-xl'
        }`}
      >
        <div className="shrink-0 px-5 sm:px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {isHostView || accessTab === 'admin' ? (
              <ShieldCheck className="w-5 h-5 text-slate-900 shrink-0" aria-hidden="true" />
            ) : (
              <Award className="w-5 h-5 text-sky-700 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-950 truncate">
                {isHostView || accessTab === 'admin'
                  ? 'Espace Moniteur · Programmation & Suivi'
                  : 'Rejoindre une séance de préparation'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-10 h-10 rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {stageState.error && (
          <div className="shrink-0 mx-5 sm:mx-6 mt-4 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center justify-between gap-3">
            <span>{stageState.error}</span>
            <button
              type="button"
              onClick={onClearError}
              className="text-rose-700 hover:text-rose-950 font-bold cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {!isHostView && !isStudentView && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/80 rounded-xl max-w-lg mx-auto">
              <button
                type="button"
                onClick={() => {
                  onClearError();
                  setAccessTab('student');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  accessTab === 'student'
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Élève · Rejoindre
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearError();
                  setAccessTab('admin');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  accessTab === 'admin'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Espace Moniteur (Admin)
              </button>
            </div>
          )}

          {isHostView
            ? renderHostDashboard()
            : isStudentView
              ? renderStudentConnected()
              : accessTab === 'admin'
                ? renderAdminPortal()
                : renderStudentJoinForm()}
        </div>
      </div>
    </div>
  );
};
