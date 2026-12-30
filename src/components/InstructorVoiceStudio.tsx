import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Mic, Play, Square, Trash2, Upload, Volume2 } from 'lucide-react';
import {
  blobToAudioDataUrl,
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

export const InstructorVoiceStudio: React.FC<InstructorVoiceStudioProps> = ({
  voiceClips,
  instructorName,
  onSaveVoiceClip,
  onDeleteVoiceClip,
}) => {
  const [groupFilter, setGroupFilter] = useState<'all' | 'demo' | 'atelier'>('all');
  const [recordingKey, setRecordingKey] = useState<VoiceClipKey | null>(null);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<VoiceClipKey | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; message: string } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartMsRef = useRef<number>(0);
  const tickIntervalRef = useRef<number>(0);
  const autoStopTimerRef = useRef<number>(0);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.onended = null;
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
      } catch {
        // ignore
      }
      previewAudioRef.current = null;
    }
    setPlayingKey(null);
  };

  const cleanupRecorderResources = () => {
    window.clearInterval(tickIntervalRef.current);
    window.clearTimeout(autoStopTimerRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
  };

  useEffect(() => {
    return () => {
      stopPreviewAudio();
      cleanupRecorderResources();
    };
  }, []);

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        cleanupRecorderResources();
        setRecordingKey(null);
      }
    }
  };

  const startRecording = async (clip: VoiceClipDescriptor) => {
    stopPreviewAudio();
    setFeedback(null);

    if (recordingKey) {
      stopRecording();
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setFeedback({
        type: 'err',
        message:
          'Micro non disponible dans ce navigateur. Tu peux aussi importer un fichier audio (MP3 ou M4A).',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickSupportedAudioRecorderMime();
      const options: MediaRecorderOptions = mimeType
        ? { mimeType, audioBitsPerSecond: 20000 }
        : { audioBitsPerSecond: 20000 };

      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;
      recordStartMsRef.current = Date.now();
      setRecordingKey(clip.key);
      setRecordElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const elapsed = Math.max(0.5, (Date.now() - recordStartMsRef.current) / 1000);
        const rawMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: rawMime });
        cleanupRecorderResources();
        setRecordingKey(null);

        if (blob.size < 400) {
          setFeedback({
            type: 'err',
            message: 'Enregistrement trop court. Parle au moins 1 seconde avant de stopper.',
          });
          return;
        }

        setBusyKey(clip.key);
        try {
          const dataUrl = await blobToAudioDataUrl(blob);
          await onSaveVoiceClip({
            clipKey: clip.key,
            audioDataUrl: dataUrl,
            durationSec: elapsed,
            recordedByName: instructorName || 'Jérôme',
          });
          setFeedback({
            type: 'ok',
            message: `Voix publiée pour « ${clip.title} » (${elapsed.toFixed(1)} s) ! Tous les élèves l’entendront.`,
          });
        } catch (err) {
          setFeedback({
            type: 'err',
            message:
              err instanceof Error
                ? err.message
                : 'Impossible d’enregistrer la voix. Vérifie ta connexion.',
          });
        } finally {
          setBusyKey(null);
        }
      };

      recorder.start(250);
      tickIntervalRef.current = window.setInterval(() => {
        setRecordElapsedSec(Math.floor((Date.now() - recordStartMsRef.current) / 1000));
      }, 250);
      autoStopTimerRef.current = window.setTimeout(() => {
        stopRecording();
      }, MAX_VOICE_CLIP_DURATION_SEC * 1000);
    } catch {
      cleanupRecorderResources();
      setRecordingKey(null);
      setFeedback({
        type: 'err',
        message:
          'Accès micro refusé. Autorise le microphone dans la barre d’adresse ou importe un fichier MP3/M4A.',
      });
    }
  };

  const handleFileImport = async (clip: VoiceClipDescriptor, file: File | null) => {
    if (!file) return;
    stopPreviewAudio();
    setFeedback(null);
    if (file.size > 185_000) {
      setFeedback({
        type: 'err',
        message:
          'Fichier audio trop lourd (> 185 Ko). Enregistre directement au micro ou compresse en MP3 court (< 20 s).',
      });
      return;
    }
    setBusyKey(clip.key);
    try {
      const dataUrl = await blobToAudioDataUrl(file);
      await onSaveVoiceClip({
        clipKey: clip.key,
        audioDataUrl: dataUrl,
        durationSec: Math.max(1, Math.min(25, Math.round(file.size / 6500))),
        recordedByName: instructorName || 'Jérôme',
      });
      setFeedback({
        type: 'ok',
        message: `Audio importé et publié pour « ${clip.title} » !`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        message: err instanceof Error ? err.message : 'Erreur lors de l’import audio.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handlePreviewClip = (clipKey: VoiceClipKey, audioDataUrl: string) => {
    if (playingKey === clipKey) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();
    const audio = new Audio(audioDataUrl);
    previewAudioRef.current = audio;
    setPlayingKey(clipKey);
    audio.onended = () => setPlayingKey(null);
    audio.onerror = () => setPlayingKey(null);
    void audio.play().catch(() => setPlayingKey(null));
  };

  const handleDelete = async (clip: VoiceClipDescriptor) => {
    stopPreviewAudio();
    setBusyKey(clip.key);
    setFeedback(null);
    try {
      await onDeleteVoiceClip(clip.key);
      setFeedback({
        type: 'ok',
        message: `Voix personnalisée retirée pour « ${clip.title} » (retour à la voix par défaut).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        message: err instanceof Error ? err.message : 'Impossible de supprimer cet audio.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const recordedCount = Object.keys(voiceClips).length;
  const visibleCatalog = VOICE_CLIP_CATALOG.filter((item) =>
    groupFilter === 'all' ? true : item.group === groupFilter,
  );

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 space-y-2">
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
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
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
        <p className="text-xs text-slate-700 leading-relaxed">
          Clique sur <strong>Enregistrer</strong>, lis ou adapte librement la consigne à voix haute
          (jusqu’à {MAX_VOICE_CLIP_DURATION_SEC} s), puis clique <strong>Stop</strong>. Ta voix est
          aussitôt partagée avec tous les élèves (la voix synthétique reste en secours pour les
          ateliers non enregistrés).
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
          const isBusyThis = busyKey === clip.key;
          const isPlayingThis = playingKey === clip.key;

          return (
            <div
              key={clip.key}
              className={`p-3.5 rounded-2xl border bg-white space-y-2.5 ${
                isRecordingThis
                  ? 'border-rose-500 ring-2 ring-rose-500/20'
                  : saved
                    ? 'border-emerald-300'
                    : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-xs sm:text-sm font-bold text-slate-950">
                      {clip.title}
                    </span>
                    {saved ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Voix {saved.recordedByName} ({saved.durationSec.toFixed(0)} s)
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
                      className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                      Stop ({recordElapsedSec}s / {MAX_VOICE_CLIP_DURATION_SEC}s)
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={Boolean(recordingKey) || isBusyThis}
                      onClick={() => void startRecording(clip)}
                      className="min-h-[38px] px-3 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {isBusyThis ? 'Envoi…' : saved ? 'Ré-enregistrer' : 'Enregistrer'}
                    </button>
                  )}

                  {saved && !isRecordingThis && (
                    <button
                      type="button"
                      onClick={() => handlePreviewClip(clip.key, saved.audioDataUrl)}
                      className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        isPlayingThis
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                      }`}
                    >
                      {isPlayingThis ? (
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
                      title="Importer un fichier audio court (MP3 / M4A / WebM < 185 Ko)"
                      className="min-h-[38px] px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline">Fichier</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="sr-only"
                        disabled={isBusyThis}
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          e.target.value = '';
                          void handleFileImport(clip, f);
                        }}
                      />
                    </label>
                  )}

                  {saved && !isRecordingThis && (
                    <button
                      type="button"
                      disabled={isBusyThis}
                      title="Supprimer cet enregistrement vocal"
                      onClick={() => void handleDelete(clip)}
                      className="min-h-[38px] w-9 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-700 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
