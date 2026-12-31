import React, { useEffect, useState } from 'react';
import { X, Users, CheckCircle2, Maximize2, Minimize2, Sparkles } from 'lucide-react';
import QRCode from 'qrcode';
import type { StageSessionSnapshot } from '../sim/stageTypes';
import { computeSchoolPrepStatus } from '../sim/schoolCurriculum';

interface StageProjectorOverlayProps {
  snapshot: StageSessionSnapshot;
  shareUrl: string;
  onClose: () => void;
}

export const StageProjectorOverlay: React.FC<StageProjectorOverlayProps> = ({
  snapshot,
  shareUrl,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 520,
      margin: 2,
      color: { dark: '#0b121e', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [onClose]);

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        void document.documentElement.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen restrictions in embedded frames
    }
  };

  const readyCount = snapshot.students.filter(
    (s) =>
      computeSchoolPrepStatus(
        s.completedModules,
        s.bestQuizScore,
        snapshot.selectedModules,
        snapshot.includeQuiz
      ).isReadyForBeach
  ).length;

  return (
    <div
      className="fixed inset-0 z-[130] bg-[#08101c] text-slate-100 flex flex-col justify-between p-6 md:p-10 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Affichage Projecteur Club-House"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400">
            {snapshot.clubName} · Affichage Club-House
          </p>
          <h1 className="font-display text-3xl md:text-4xl font-extrabold text-white mt-1">
            {snapshot.groupName}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Moniteur : <strong className="text-slate-200">{snapshot.instructorName}</strong>
            {snapshot.scheduledDate ? ` · ${snapshot.scheduledDate}` : ''}
            {snapshot.allowGuestTracking ? ' · Accès libre par prénom (sans compte Google)' : ''}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer min-h-[44px]"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span>{isFullscreen ? 'Quitter plein écran' : 'Plein écran'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer min-h-[44px]"
          >
            <X className="w-4 h-4" />
            <span>Fermer (Échap)</span>
          </button>
        </div>
      </div>

      {/* Main split: Giant QR + Code on left, Live roster on right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center my-auto py-6">
        <div className="lg:col-span-6 flex flex-col items-center text-center">
          <div className="rounded-3xl bg-white p-5 shadow-2xl border-4 border-amber-400/80">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code séance ${snapshot.code}`}
                className="w-64 h-64 sm:w-80 sm:h-80 md:w-96 md:h-96 object-contain"
              />
            ) : (
              <div className="w-72 h-72 flex items-center justify-center text-slate-900 font-semibold">
                Génération du QR code...
              </div>
            )}
          </div>

          <p className="text-sm uppercase tracking-[0.22em] text-slate-400 font-bold mt-6">
            Scanne le QR code ou saisis le code séance
          </p>
          <div className="mt-2 font-mono-tabular text-6xl sm:text-7xl md:text-8xl font-black tracking-[0.18em] text-amber-300 select-all">
            {snapshot.code}
          </div>
          {snapshot.instructorNote && (
            <p className="mt-4 max-w-xl text-base text-slate-300 leading-relaxed">
              « {snapshot.instructorNote} »
            </p>
          )}
        </div>

        {/* Live arriving students panel */}
        <div className="lg:col-span-6 rounded-2xl border border-slate-800 bg-slate-900/65 p-6">
          <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <Users className="w-6 h-6 text-sky-400" />
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  Élèves connectés en direct
                </h2>
                <p className="text-xs text-slate-400">
                  {snapshot.selectedModules.length} atelier
                  {snapshot.selectedModules.length > 1 ? 's' : ''}
                  {snapshot.includeQuiz ? ' + Quiz sécurité' : ''}
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono-tabular text-3xl font-extrabold text-white">
                {snapshot.students.length}
              </div>
              <div className="text-xs text-emerald-400 font-semibold font-mono-tabular">
                {readyCount} prêt{readyCount > 1 ? 's' : ''} plage
              </div>
            </div>
          </div>

          {snapshot.students.length === 0 ? (
            <div className="py-12 text-center">
              <Sparkles className="w-8 h-8 text-amber-400/70 mx-auto mb-3" />
              <p className="text-base font-semibold text-slate-200">
                En attente du premier élève...
              </p>
              <p className="text-sm text-slate-400 mt-1">
                Les prénoms apparaissent ici dès que les élèves rejoignent la séance.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
              {snapshot.students.map((student) => {
                const prog = computeSchoolPrepStatus(
                  student.completedModules,
                  student.bestQuizScore,
                  snapshot.selectedModules,
                  snapshot.includeQuiz
                );
                return (
                  <div
                    key={student.id}
                    className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 ${
                      prog.isReadyForBeach
                        ? 'border-emerald-500/45 bg-emerald-950/30'
                        : 'border-slate-800 bg-slate-950/65'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-base text-white truncate">
                        {student.name}
                      </div>
                      <div className="text-xs text-slate-400 font-mono-tabular mt-0.5">
                        {prog.completedCount}/{prog.totalModules} ateliers
                        {student.bestQuizScore !== null ? ` · Quiz ${student.bestQuizScore}/6` : ''}
                      </div>
                    </div>
                    {prog.isReadyForBeach ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300 shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                        Prêt
                      </span>
                    ) : (
                      <span className="font-mono-tabular text-sm font-bold text-sky-300 shrink-0">
                        {prog.overallPercent}%
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Footer instruction */}
      <div className="border-t border-slate-800/80 pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>CVBM · Plage de Lestrevet · Préparation virtuelle avant mise à la plage</span>
        <span className="font-mono-tabular text-slate-500 truncate max-w-md">{shareUrl}</span>
      </div>
    </div>
  );
};
