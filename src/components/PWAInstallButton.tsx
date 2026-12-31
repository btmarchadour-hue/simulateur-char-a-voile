import React, { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false, className = '' }) => {
  const { canInstall, isIOSInstallable, isInstalled, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!canInstall && !isIOSInstallable)) return null;

  const handleClick = async () => {
    if (canInstall) {
      await install();
    } else if (isIOSInstallable) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Installer l'application sur cet appareil (mode hors-ligne plage)"
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 hover:text-white transition-colors font-semibold cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-[11px] min-h-[36px]' : 'px-3.5 py-2 text-xs min-h-[44px]'
        } ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Installer' : 'Installer sur cet appareil'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Installer l'application sur iPhone ou iPad"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-700/80 bg-[#0d1626] p-5 text-slate-100 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-400">
                  Installation hors-ligne · iOS
                </p>
                <h3 className="font-display text-lg font-bold text-white mt-0.5">
                  Ajouter CVBM Voile à l&apos;écran d&apos;accueil
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-2 -mr-1 -mt-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed mt-3">
              L&apos;application s&apos;ouvre en plein écran et reste utilisable même sans réseau sur la plage de Lestrevet.
            </p>

            <ol className="mt-4 space-y-3 text-xs text-slate-200">
              <li className="flex items-start gap-2.5">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 font-mono-tabular font-bold text-sky-300">
                  1
                </span>
                <span className="pt-0.5">
                  Touchez le bouton <Share className="inline w-3.5 h-3.5 text-sky-300 mx-0.5 -mt-0.5" />{' '}
                  <strong>Partager</strong> dans la barre Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 font-mono-tabular font-bold text-sky-300">
                  2
                </span>
                <span className="pt-0.5">
                  Faites défiler et choisissez{' '}
                  <PlusSquare className="inline w-3.5 h-3.5 text-sky-300 mx-0.5 -mt-0.5" />{' '}
                  <strong>Sur l&apos;écran d&apos;accueil</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 font-mono-tabular font-bold text-sky-300">
                  3
                </span>
                <span className="pt-0.5">
                  Validez <strong>Ajouter</strong> en haut à droite.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs py-2.5 min-h-[44px] transition-colors cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};
