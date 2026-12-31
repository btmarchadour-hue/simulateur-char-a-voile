import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  convertBlobToUniversalAudioDataUrl,
  formatVoiceSaveError,
  MAX_VOICE_CLIP_DURATION_SEC,
  pickSupportedAudioRecorderMime,
  VOICE_CLIP_CATALOG,
  type VoiceClipDescriptor,
  type VoiceClipKey,
  type VoiceClipRecord,
} from '../sim/voiceClips';

interface InstructorVoiceStudioProps {
  voiceClips: Record<string, VoiceClipRecord>;
  instructorName: string;
  onSaveVoiceClip: (params: {
    clipKey: VoiceClipKey;
    audioDataUrl: string;
    durationSec: number;
    recordedByName: string;
  }) => Promise<void>;
  onDeleteVoiceClip: (clipKey: VoiceClipKey) => Promise<void>;
}

interface PendingVoiceDraft {
  clipKey: VoiceClipKey;
  clipTitle: string;
  audioDataUrl: string;
  durationSec: number;
  universalIosReady: boolean;
}

type MicPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

function describeMicError(err: unknown): string {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name: unknown }).name)
      : '';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Aucun microphone détecté sur cet appareil. Branche un micro ou importe un fichier MP3/M4A.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Le micro est déjà utilisé par une autre application (visio, dictaphone…). Ferme-la puis réessaie.';
  }
  if (name === 'SecurityError') {
    return 'Le micro nécessite une connexion sécurisée (HTTPS) et l’autorisation du navigateur.';
  }
  return 'Accès micro bloqué. Clique sur l’icône cadenas/micro dans la barre d’adresse pour autoriser le microphone, puis recharge si besoin (ou importe un MP3/M4A).';
}

async function requestMicrophoneStream(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch (err) {
    const name =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name: unknown }).name)
        : '';
    if (
      name === 'OverconstrainedError' ||
      name === 'ConstraintNotSatisfiedError' ||
      name === 'TypeError'
    ) {
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    throw err;
  }
}

export const InstructorVoiceStudio: React.FC<InstructorVoiceStudioProps> = ({
  voiceClips,
  instructorName,
  onSaveVoiceClip,
  onDeleteVoiceClip,
}) => {
  const [groupFilter, setGroupFilter] = useState<'all' | 'demo' | 'atelier'>('all');
  const [micStatus, setMicStatus] = useState<MicPermissionState>('unknown');
  const [activatingMic, setActivatingMic] = useState(false);
  const [recordingKey, setRecordingKey] = useState<VoiceClipKey | null>(null);
  const [processingKey, setProcessingKey] = useState<VoiceClipKey | null>(null);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [pendingDraft, setPendingDraft] = useState<PendingVoiceDraft | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<VoiceClipKey | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<VoiceClipKey | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);

  const isMountedRef = useRef<boolean>(true);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartMsRef = useRef<number>(0);
  const tickIntervalRef = useRef<number>(0);
  const autoStopTimerRef = useRef<number>(0);
  const stopWatchdogTimerRef = useRef<number>(0);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const hasMediaRecorder =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  useEffect(() => {
    if (!hasMediaRecorder) {
      setMicStatus('unsupported');
      return;
    }
    let active = true;
    let statusObj: PermissionStatus | null = null;
    const onChange = () => {
      if (!active || !statusObj) return;
      setMicStatus(statusObj.state as MicPermissionState);
    };
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      void navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((res) => {
          if (!active) return;
          statusObj = res;
          setMicStatus(res.state as MicPermissionState);
          res.addEventListener('change', onChange);
        })
        .catch(() => {
          if (active) setMicStatus('prompt');
        });
    } else {
      setMicStatus('prompt');
    }
    return () => {
      active = false;
      if (statusObj) {
        statusObj.removeEventListener('change', onChange);
      }
    };
  }, [hasMediaRecorder]);

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.onended = null;
        previewAudioRef.current.onerror = null;
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
      } catch {
        // ignore
      }
      previewAudioRef.current = null;
    }
    if (isMountedRef.current) {
      setPlayingKey(null);
    }
  };

  const cleanupRecorderResources = () => {
    window.clearInterval(tickIntervalRef.current);
    window.clearTimeout(autoStopTimerRef.current);
    window.clearTimeout(stopWatchdogTimerRef.current);
    tickIntervalRef.current = 0;
    autoStopTimerRef.current = 0;
    stopWatchdogTimerRef.current = 0;
    if (mediaRecorderRef.current) {
      try {
        mediaRecorderRef.current.ondataavailable = null;
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.onerror = null;
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      streamRef.current = null;
    }
    chunksRef.current = [];
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopPreviewAudio();
      cleanupRecorderResources();
    };
  }, []);

  const handleActivateMic = async () => {
    if (!hasMediaRecorder) {
      setMicStatus('unsupported');
      setFeedback({
        type: 'err',
        message:
          'Micro non disponible dans ce navigateur. Tu peux aussi importer un fichier audio (MP3 ou M4A).',
      });
      return;
    }
    setActivatingMic(true);
    setFeedback(null);
    try {
      const stream = await requestMicrophoneStream();
      const micLabel = stream.getAudioTracks()[0]?.label?.trim();
      stream.getTracks().forEach((t) => t.stop());
      setMicStatus('granted');
      setFeedback({
        type: 'ok',
        message: micLabel
          ? `Micro activé et prêt (${micLabel}) ! Tu peux enregistrer et réécouter avant de publier.`
          : 'Micro activé et prêt ! Tu peux enregistrer et réécouter avant de publier.',
      });
    } catch (err) {
      const name =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name: unknown }).name)
          : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicStatus('denied');
      }
      setFeedback({
        type: 'err',
        message: describeMicError(err),
      });
    } finally {
      setActivatingMic(false);
    }
  };

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        // Watchdog guarantees UI can never freeze if browser fails to fire onstop
        window.clearTimeout(stopWatchdogTimerRef.current);
        stopWatchdogTimerRef.current = window.setTimeout(() => {
          cleanupRecorderResources();
          if (isMountedRef.current) {
            setRecordingKey(null);
            setProcessingKey(null);
            setFeedback({
              type: 'err',
              message:
                'L’arrêt de l’enregistrement n’a pas répondu. Réessaie ou utilise le bouton Fichier (MP3/M4A).',
            });
          }
        }, 2500);
        rec.stop();
      } catch {
        cleanupRecorderResources();
        setRecordingKey(null);
      }
    } else {
      cleanupRecorderResources();
      setRecordingKey(null);
    }
  };

  const startRecording = async (clip: VoiceClipDescriptor) => {
    stopPreviewAudio();
    setFeedback(null);
    setConfirmDeleteKey(null);

    if (recordingKey) {
      stopRecording();
      return;
    }

    if (!hasMediaRecorder) {
      setMicStatus('unsupported');
      setFeedback({
        type: 'err',
        message:
          'Micro non disponible dans ce navigateur. Tu peux aussi importer un fichier audio (MP3 ou M4A).',
      });
      return;
    }

    // Clear previous draft on this clip when starting a fresh take
    if (pendingDraft?.clipKey === clip.key) {
      setPendingDraft(null);
    }

    try {
      const stream = await requestMicrophoneStream();
      if (!isMountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      setMicStatus('granted');
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickSupportedAudioRecorderMime();
      const isMp4 = Boolean(mimeType && mimeType.includes('mp4'));
      let recorder: MediaRecorder;
      try {
        // Omit low bitrate for MP4/AAC (Safari/mobile AAC encoders can choke below 48 kbps)
        const options: MediaRecorderOptions = mimeType
          ? isMp4
            ? { mimeType }
            : { mimeType, audioBitsPerSecond: 32000 }
          : {};
        recorder = new MediaRecorder(stream, options);
      } catch {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      }
      mediaRecorderRef.current = recorder;
      recordStartMsRef.current = Date.now();
      setRecordingKey(clip.key);
      setRecordElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        cleanupRecorderResources();
        if (!isMountedRef.current) return;
        setRecordingKey(null);
        setProcessingKey(null);
        setFeedback({
          type: 'err',
          message:
            'Le micro a rencontré une erreur pendant l’enregistrement. Réessaie ou importe un fichier MP3/M4A.',
        });
      };

      recorder.onstop = async () => {
        window.clearTimeout(stopWatchdogTimerRef.current);
        const elapsed = Math.max(0.5, (Date.now() - recordStartMsRef.current) / 1000);
        const rawMime = recorder.mimeType || mimeType || 'audio/webm';
        const capturedChunks = chunksRef.current.slice();
        cleanupRecorderResources();
        if (!isMountedRef.current) return;
        setRecordingKey(null);

        const blob = new Blob(capturedChunks, { type: rawMime });
        if (blob.size < 300) {
          setFeedback({
            type: 'err',
            message: 'Enregistrement trop court ou vide. Parle au moins 1 seconde avant de stopper.',
          });
          return;
        }

        setProcessingKey(clip.key);
        try {
          const { dataUrl, universalIosReady } = await convertBlobToUniversalAudioDataUrl(blob);
          if (!isMountedRef.current) return;
          setPendingDraft({
            clipKey: clip.key,
            clipTitle: clip.title,
            audioDataUrl: dataUrl,
            durationSec: elapsed,
            universalIosReady,
          });
          setFeedback({
            type: 'ok',
            message: `Brouillon prêt pour « ${clip.title} » (${elapsed.toFixed(1)} s). Écoute-le puis clique sur « Publier ».`,
          });
        } catch (err) {
          if (!isMountedRef.current) return;
          setFeedback({
            type: 'err',
            message:
              err instanceof Error
                ? err.message
                : 'Impossible de préparer l’audio. Essaie un enregistrement légèrement plus court.',
          });
        } finally {
          if (isMountedRef.current) {
            setProcessingKey(null);
          }
        }
      };

      // Start without a short timeslice so the browser emits one clean, non-corrupted container on stop()
      recorder.start();
      tickIntervalRef.current = window.setInterval(() => {
        if (!isMountedRef.current) return;
        setRecordElapsedSec(Math.floor((Date.now() - recordStartMsRef.current) / 1000));
      }, 500);
      autoStopTimerRef.current = window.setTimeout(() => {
        stopRecording();
      }, MAX_VOICE_CLIP_DURATION_SEC * 1000);
    } catch (err) {
      cleanupRecorderResources();
      if (!isMountedRef.current) return;
      setRecordingKey(null);
      const name =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name: unknown }).name)
          : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicStatus('denied');
      }
      setFeedback({
        type: 'err',
        message: describeMicError(err),
      });
    }
  };

  const handlePublishDraft = async () => {
    if (!pendingDraft) return;
    stopPreviewAudio();
    setBusyKey(pendingDraft.clipKey);
    setFeedback(null);
    try {
      await onSaveVoiceClip({
        clipKey: pendingDraft.clipKey,
        audioDataUrl: pendingDraft.audioDataUrl,
        durationSec: pendingDraft.durationSec,
        recordedByName: instructorName || 'Jérôme',
      });
      if (!isMountedRef.current) return;
      setFeedback({
        type: 'ok',
        message: `Voix publiée pour « ${pendingDraft.clipTitle} » (${pendingDraft.durationSec.toFixed(1)} s) · Compatible iPhone, Android et PC !`,
      });
      setPendingDraft(null);
    } catch (err) {
      if (!isMountedRef.current) return;
      setFeedback({
        type: 'err',
        message: formatVoiceSaveError(err),
      });
    } finally {
      if (isMountedRef.current) {
        setBusyKey(null);
      }
    }
  };

  const handleFileImport = async (clip: VoiceClipDescriptor, file: File | null) => {
    if (!file) return;
    stopPreviewAudio();
    setFeedback(null);
    setConfirmDeleteKey(null);
    if (file.size > 4_000_000) {
      setFeedback({
        type: 'err',
        message:
          'Fichier audio trop lourd (> 4 Mo). Importe un mémo vocal court (< 25 s) ou enregistre directement au micro.',
      });
      return;
    }
    setProcessingKey(clip.key);
    try {
      const { dataUrl, universalIosReady } = await convertBlobToUniversalAudioDataUrl(file);
      if (!isMountedRef.current) return;
      setPendingDraft({
        clipKey: clip.key,
        clipTitle: clip.title,
        audioDataUrl: dataUrl,
        durationSec: Math.max(1, Math.min(25, Math.round(file.size / 6500))),
        universalIosReady,
      });
      setFeedback({
        type: 'ok',
        message: `Fichier chargé pour « ${clip.title} ». Écoute-le puis clique sur « Publier ».`,
      });
    } catch (err) {
      if (!isMountedRef.current) return;
      setFeedback({
        type: 'err',
        message: err instanceof Error ? err.message : 'Erreur lors de l’import audio.',
      });
    } finally {
      if (isMountedRef.current) {
        setProcessingKey(null);
      }
    }
  };

  const handlePreviewAudio = (keyId: string, audioDataUrl: string) => {
    if (playingKey === keyId) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();
    const audio = new Audio(audioDataUrl);
    previewAudioRef.current = audio;
    setPlayingKey(keyId);
    audio.onended = () => setPlayingKey(null);
    audio.onerror = () => {
      setPlayingKey(null);
      setFeedback({
        type: 'err',
        message: 'Impossible de relire cet audio sur cet appareil. Ré-enregistre pour le convertir en format universel.',
      });
    };
    void audio.play().catch(() => setPlayingKey(null));
  };

  const handleConfirmDelete = async (clip: VoiceClipDescriptor) => {
    stopPreviewAudio();
    setConfirmDeleteKey(null);
    setBusyKey(clip.key);
    setFeedback(null);
    try {
      await onDeleteVoiceClip(clip.key);
      setFeedback({
        type: 'ok',
        message: `Voix personnalisée retirée pour « ${clip.title} » (retour à la voix par défaut).`,
      });
    } catch (err) {
      if (!isMountedRef.current) return;
      setFeedback({
        type: 'err',
        message: formatVoiceSaveError(err),
      });
    } finally {
      if (isMountedRef.current) {
        setBusyKey(null);
      }
    }
  };

  const recordedCount = Object.keys(voiceClips).length;
  const visibleCatalog = VOICE_CLIP_CATALOG.filter((item) =>
    groupFilter === 'all' ? true : item.group === groupFilter,
  );

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
            <h4 className="font-display text-sm font-bold text-slate-950">
              Studio Voix du Moniteur ({recordedCount}/{VOICE_CLIP_CATALOG.length} enregistrés)
            </h4>
          </div>
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
            {(
              [
                { id: 'all', label: `Tout (${VOICE_CLIP_CATALOG.length})` },
                { id: 'demo', label: 'Démo (7)' },
                { id: 'atelier', label: 'Ateliers (12)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                  groupFilter === tab.id
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Explicit Microphone Activation & Status Bar */}
        <div
          className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2.5 ${
            micStatus === 'granted'
              ? 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
              : micStatus === 'denied' || micStatus === 'unsupported'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-white border-sky-200 text-slate-800'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1 text-xs">
            {micStatus === 'granted' ? (
              <Mic className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            ) : (
              <MicOff className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            )}
            <span className="font-semibold leading-snug">
              {micStatus === 'granted'
                ? 'Micro autorisé et prêt · Conversion automatique iPhone / Android / PC.'
                : micStatus === 'denied'
                  ? 'Micro bloqué par le navigateur (autorise-le puis réessaie, ou importe un MP3/M4A).'
                  : micStatus === 'unsupported'
                    ? 'Enregistrement micro indisponible ici — utilise le bouton Fichier (MP3/M4A).'
                    : 'Active ton microphone pour enregistrer directement tes consignes.'}
            </span>
          </div>
          {micStatus !== 'unsupported' && (
            <button
              type="button"
              disabled={activatingMic || Boolean(recordingKey)}
              onClick={() => void handleActivateMic()}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                micStatus === 'granted'
                  ? 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-sky-700 hover:bg-sky-800 text-white'
              }`}
            >
              <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {activatingMic
                ? 'Activation…'
                : micStatus === 'granted'
                  ? 'Tester le micro'
                  : 'Activer le micro'}
            </button>
          )}
        </div>

        <p className="text-xs text-slate-700 leading-relaxed">
          Clique sur <strong>Enregistrer</strong>, lis ou adapte librement la consigne (jusqu’à{' '}
          {MAX_VOICE_CLIP_DURATION_SEC} s), clique <strong>Stop</strong>, puis{' '}
          <strong>réécoute ton brouillon</strong> avant de le <strong>Publier</strong>. Ta voix joue
          sur les 7 étapes de la démo et au lancement de chacun des 12 ateliers (format universel
          iPhone, Android &amp; PC).
        </p>
      </div>

      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="space-y-2.5">
        {visibleCatalog.map((clip) => {
          const saved = voiceClips[clip.key];
          const isRecordingThis = recordingKey === clip.key;
          const isProcessingThis = processingKey === clip.key;
          const isBusyThis = busyKey === clip.key;
          const isPlayingSaved = playingKey === clip.key;
          const hasDraftThis = pendingDraft?.clipKey === clip.key;
          const isPlayingDraft = playingKey === `draft_${clip.key}`;
          const isConfirmingDelete = confirmDeleteKey === clip.key;
          const savedIsWebmOnly = Boolean(saved?.audioDataUrl.startsWith('data:audio/webm'));

          return (
            <div
              key={clip.key}
              className={`p-3.5 rounded-2xl border bg-white space-y-2.5 ${
                isRecordingThis
                  ? 'border-rose-500 ring-2 ring-rose-500/20'
                  : hasDraftThis
                    ? 'border-amber-400 ring-2 ring-amber-400/20'
                    : saved
                      ? 'border-emerald-300'
                      : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-display text-xs sm:text-sm font-bold text-slate-950">
                      {clip.title}
                    </span>
                    {saved ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Voix {saved.recordedByName} ({saved.durationSec.toFixed(0)} s)
                        {savedIsWebmOnly && (
                          <span className="text-amber-700 font-semibold">
                            · Ré-enregistrer pour iPhone
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-400">
                        Voix synthétique par défaut
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed italic">
                    « {clip.suggestedScript} »
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {isRecordingThis ? (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Square className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                      Stop ({recordElapsedSec}s / {MAX_VOICE_CLIP_DURATION_SEC}s)
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={Boolean(recordingKey) || isBusyThis || isProcessingThis}
                      onClick={() => void startRecording(clip)}
                      className="min-h-[40px] px-3 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {isProcessingThis
                        ? 'Conversion…'
                        : isBusyThis
                          ? 'Envoi…'
                          : saved
                            ? 'Ré-enregistrer'
                            : 'Enregistrer'}
                    </button>
                  )}

                  {saved && !isRecordingThis && (
                    <button
                      type="button"
                      onClick={() => handlePreviewAudio(clip.key, saved.audioDataUrl)}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        isPlayingSaved
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                      }`}
                    >
                      {isPlayingSaved ? (
                        <>
                          <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          Lecture…
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          Écouter
                        </>
                      )}
                    </button>
                  )}

                  {!isRecordingThis && (
                    <label
                      title="Importer un fichier audio court (MP3 / M4A / WAV < 185 Ko)"
                      className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">Fichier</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="sr-only"
                        disabled={isBusyThis || isProcessingThis}
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          e.target.value = '';
                          void handleFileImport(clip, f);
                        }}
                      />
                    </label>
                  )}

                  {saved && !isRecordingThis && !isConfirmingDelete && (
                    <button
                      type="button"
                      disabled={isBusyThis}
                      title="Supprimer cet enregistrement vocal"
                      onClick={() => setConfirmDeleteKey(clip.key)}
                      className="min-h-[40px] w-10 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-700 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Inline 2-step delete confirmation */}
              {isConfirmingDelete && (
                <div className="pt-2 border-t border-rose-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-rose-800">
                    Retirer la voix enregistrée pour cette étape ?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(null)}
                      className="min-h-[34px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      disabled={isBusyThis}
                      onClick={() => void handleConfirmDelete(clip)}
                      className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                    >
                      Confirmer
                    </button>
                  </div>
                </div>
              )}

              {/* Pre-listen Draft Bar before publishing to students */}
              {hasDraftThis && pendingDraft && !isRecordingThis && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-amber-950">
                    Brouillon prêt ({pendingDraft.durationSec.toFixed(1)} s)
                    {pendingDraft.universalIosReady && (
                      <span className="text-emerald-800 font-bold"> · Compatible iPhone &amp; Android</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handlePreviewAudio(`draft_${clip.key}`, pendingDraft.audioDataUrl)
                      }
                      className={`min-h-[36px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        isPlayingDraft
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-amber-300 text-slate-900 hover:bg-amber-100'
                      }`}
                    >
                      {isPlayingDraft ? (
                        <>
                          <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          Stop lecture
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          Réécouter
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusyThis}
                      onClick={() => void handlePublishDraft()}
                      className="min-h-[36px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {isBusyThis ? 'Publication…' : 'Publier pour les élèves'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusyThis}
                      onClick={() => void startRecording(clip)}
                      className="min-h-[36px] px-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Refaire
                    </button>
                    <button
                      type="button"
                      disabled={isBusyThis}
                      aria-label="Annuler ce brouillon"
                      onClick={() => {
                        stopPreviewAudio();
                        setPendingDraft(null);
                      }}
                      className="min-h-[36px] w-9 rounded-xl hover:bg-amber-100 text-slate-500 hover:text-slate-900 inline-flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* Lightweight Live Recording Timer Bar (zero extra AudioContext or 60fps re-renders) */}
              {isRecordingThis && (
                <div className="pt-1 flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-700 whitespace-nowrap">
                    <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" aria-hidden="true" />
                    Enregistrement…
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-rose-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-rose-600 transition-[width] duration-300"
                      style={{
                        width: `${Math.max(
                          4,
                          Math.min(100, Math.round((recordElapsedSec / MAX_VOICE_CLIP_DURATION_SEC) * 100)),
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono-tabular text-[11px] font-bold text-slate-600 whitespace-nowrap">
                    {recordElapsedSec}s / {MAX_VOICE_CLIP_DURATION_SEC}s
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
