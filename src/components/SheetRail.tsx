import React, { useRef } from 'react';
import { MousePointer2, Sparkles, Unlock } from 'lucide-react';
import type { SailFlowState } from '../sim/types';

interface SheetRailProps {
  sheetTrim: number; // 0 (choqué) -> 1 (bordé)
  sailFlow?: SailFlowState;
  assistSheet: boolean;
  mouseSheetTracking: boolean;
  released: boolean;
  examLocked: boolean;
  drawerOpen: boolean;
  rightOffsetPx?: number;
  simplified?: boolean;
  onSheetChange: (val: number) => void;
  onToggleAssist: () => void;
  onToggleMouseTracking: () => void;
  onDumpSheet: () => void;
  onRearmAutoRelease?: () => void;
}

export const SheetRail: React.FC<SheetRailProps> = ({
  sheetTrim,
  sailFlow,
  assistSheet,
  mouseSheetTracking,
  released,
  examLocked,
  drawerOpen,
  rightOffsetPx,
  simplified = false,
  onSheetChange,
  onToggleAssist,
  onToggleMouseTracking,
  onDumpSheet,
  onRearmAutoRelease,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientY = (clientY: number) => {
    if (released || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    // Top (0%) = Choqué (0), Bottom (100%) = Bordé poulie dans poulie (1)
    const ratio = (clientY - rect.top) / Math.max(1, rect.height);
    onSheetChange(Math.max(0, Math.min(1, ratio)));
  };

  const pct = Math.round(sheetTrim * 100);
  const resolvedRight = rightOffsetPx !== undefined ? rightOffsetPx : drawerOpen ? 324 : 44;

  return (
    <aside
      aria-label="Rail d'écoute"
      style={{ right: resolvedRight }}
      className={`fixed ${
        simplified ? 'bottom-3' : 'top-1/2 -translate-y-1/2'
      } z-10 w-[66px] bg-[#0b121e]/90 border border-white/12 rounded-xl p-2 text-slate-100 flex flex-col items-center gap-1.5 pointer-events-auto select-none transition-[right] duration-200`}
    >
      <div className="text-[10px] font-semibold text-slate-300 tracking-wide uppercase">
        Écoute
      </div>

      <div className="text-[10px] text-slate-400">{simplified ? 'Ouvrir' : 'Choqué'}</div>

      {/* Interactive vertical sheet rope rail */}
      <div
        ref={trackRef}
        role="slider"
        aria-label="Réglage vertical de l'écoute (Haut = choqué, Bas = bordé)"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        tabIndex={0}
        onPointerDown={(e) => {
          if (released) return;
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientY(e.clientY);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        className={`relative w-7 h-40 rounded-lg bg-slate-900 border border-white/15 overflow-hidden ${
          released ? 'opacity-45 cursor-not-allowed' : 'cursor-ns-resize'
        }`}
      >
        {/* Filled tension bar from top down */}
        <div
          className={`absolute top-0 left-0 right-0 transition-all duration-75 ${
            released
              ? 'bg-rose-500/40'
              : assistSheet
                ? 'bg-emerald-400/35'
                : 'bg-sky-400/40'
          }`}
          style={{ height: `${pct}%` }}
        />

        {/* Rope knot handle */}
        <div
          className={`absolute left-1 right-1 h-3 rounded-sm border transition-all duration-75 ${
            released
              ? 'bg-rose-500 border-rose-200'
              : assistSheet
                ? 'bg-emerald-400 border-emerald-100'
                : 'bg-sky-400 border-white'
          }`}
          style={{ top: `calc(${pct}% - 6px)` }}
        />
      </div>

      <div className="text-[10px] text-slate-400">{simplified ? 'Fermer' : 'Bordé'}</div>

      <div className="font-mono-tabular text-xs font-bold text-white">{pct}%</div>

      {sailFlow && (
        <div
          className={`text-[9px] font-bold uppercase tracking-wide ${
            sailFlow === 'optimal'
              ? 'text-emerald-300'
              : sailFlow === 'decroche'
                ? 'text-amber-300'
                : 'text-slate-400'
          }`}
        >
          {sailFlow === 'optimal'
            ? 'Optimal'
            : sailFlow === 'decroche'
              ? 'Sur-bordé'
              : 'Faseye'}
        </div>
      )}

      <div className="w-full h-px bg-white/10" />

      {released && onRearmAutoRelease ? (
        <button
          type="button"
          onClick={onRearmAutoRelease}
          title="Réarmer le largueur NELLY pour reprendre la voile"
          className="w-full py-1.5 px-1 text-[10px] font-semibold rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer"
        >
          Réarmer
        </button>
      ) : (
        <>
          <button
            type="button"
            disabled={examLocked}
            onClick={onToggleAssist}
            title="Réglage automatique de la voile (idéal débutant)"
            className={`w-full py-1 px-1 text-[10px] font-semibold rounded-md border flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
              assistSheet
                ? 'bg-emerald-400 text-slate-950 border-emerald-400'
                : 'bg-slate-800 text-slate-300 border-white/10 hover:text-white'
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
            Auto
          </button>

          {!simplified && (
            <button
              type="button"
              disabled={released}
              onClick={onToggleMouseTracking}
              title="Suivi souris écoute [T] : monter/descendre la souris choque ou borde"
              className={`w-full py-1 px-1 text-[10px] font-semibold rounded-md border flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
                mouseSheetTracking
                  ? 'bg-sky-400 text-slate-950 border-sky-400'
                  : 'bg-slate-800 text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              <MousePointer2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              [T]
            </button>
          )}

          <button
            type="button"
            disabled={released}
            onClick={onDumpSheet}
            title="Tout choquer immédiatement [X]"
            className="w-full py-1 px-1 text-[10px] font-semibold rounded-md border bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border-rose-400/40 flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <Unlock className="w-3 h-3 shrink-0" aria-hidden="true" />
            [X]
          </button>
        </>
      )}
    </aside>
  );
};
