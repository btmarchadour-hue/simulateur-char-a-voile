import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, OctagonX, Play } from 'lucide-react';
import type { SimTelemetry, SteerFeel } from '../sim/types';

interface PalonnierWidgetProps {
  telemetry: SimTelemetry;
  steerFeel: SteerFeel;
  simplified?: boolean;
  onChangeSteerFeel: (feel: SteerFeel) => void;
  onDirectSteer: (steer: number | null) => void;
  onHoldSteer: (dir: -1 | 0 | 1) => void;
  onBrakeToWind: () => void;
  onPushStart: () => void;
}

const FEELS: Array<{ id: SteerFeel; label: string }> = [
  { id: 'doux', label: 'Doux' },
  { id: 'fin', label: 'Fin' },
  { id: 'direct', label: 'Direct' },
];

export const PalonnierWidget: React.FC<PalonnierWidgetProps> = ({
  telemetry,
  steerFeel,
  simplified = false,
  onChangeSteerFeel,
  onDirectSteer,
  onHoldSteer,
  onBrakeToWind,
  onPushStart,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateSteerFromClientX = (clientX: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const norm = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    onDirectSteer(Math.max(-1, Math.min(1, norm)));
  };

  // Visual knob position (0% left, 50% center, 100% right)
  const knobPct = 50 + Math.max(-1, Math.min(1, telemetry.steer)) * 46;

  return (
    <aside
      aria-label="Palonnier de direction"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-10 w-[308px] bg-[#0b121e]/90 border border-white/12 rounded-xl p-2.5 text-slate-100 pointer-events-auto select-none"
    >
      {/* Header: Title + Live Steer Angle + Toucher selector */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        {simplified ? (
          <>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              Direction (Q/D ou ←/→)
            </span>
            <span className="font-mono-tabular text-[11px] font-bold text-sky-300">
              {telemetry.steerDeg > 0.5 ? '+' : ''}
              {telemetry.steerDeg.toFixed(0)}°
              {Math.abs(telemetry.heelDeg) > 4 && (
                <span className="ml-2 text-amber-300">
                  Gîte {Math.abs(telemetry.heelDeg).toFixed(0)}°
                </span>
              )}
            </span>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="font-semibold uppercase tracking-wider text-slate-400">
                Direction (Q/D · ←/→)
              </span>
              <span className="font-mono-tabular font-bold text-sky-300">
                {telemetry.steerDeg > 0 ? '+' : ''}
                {telemetry.steerDeg.toFixed(0)}°
              </span>
            </div>

            <div className="flex items-center gap-0.5 bg-slate-900 rounded-md p-0.5 border border-white/10">
              {FEELS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onChangeSteerFeel(f.id)}
                  className={`px-1.5 py-0.5 text-[10px] font-medium rounded cursor-pointer transition-colors ${
                    steerFeel === f.id
                      ? 'bg-sky-400 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Interactive Palonnier Bar */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onPointerDown={() => onHoldSteer(-1)}
          onPointerUp={() => onHoldSteer(0)}
          onPointerLeave={() => onHoldSteer(0)}
          onPointerCancel={() => onHoldSteer(0)}
          title="Virer à gauche (Q / ←)"
          className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 active:bg-sky-400 active:text-slate-950 border border-white/10 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>

        <div
          ref={trackRef}
          role="slider"
          aria-label="Barre du palonnier"
          aria-valuemin={-34}
          aria-valuemax={34}
          aria-valuenow={Math.round(telemetry.steerDeg)}
          tabIndex={0}
          onPointerDown={(e) => {
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateSteerFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateSteerFromClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            draggingRef.current = false;
            onDirectSteer(null);
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
            onDirectSteer(null);
          }}
          className="relative flex-1 h-7 rounded-lg bg-[#0d1829] border border-white/12 cursor-ew-resize overflow-hidden"
        >
          {/* Center zero tick */}
          <div className="absolute top-1 bottom-1 left-1/2 w-px bg-white/25" />
          {/* Left / Right scale ticks */}
          <div className="absolute top-2 bottom-2 left-1/4 w-px bg-white/10" />
          <div className="absolute top-2 bottom-2 left-3/4 w-px bg-white/10" />

          {/* Active deflection fill */}
          {Math.abs(telemetry.steer) > 0.02 && (
            <div
              className="absolute top-1.5 bottom-1.5 bg-sky-400/30"
              style={
                telemetry.steer >= 0
                  ? { left: '50%', width: `${Math.min(48, telemetry.steer * 46)}%` }
                  : {
                      right: '50%',
                      width: `${Math.min(48, Math.abs(telemetry.steer) * 46)}%`,
                    }
              }
            />
          )}

          {/* Footbar knob */}
          <div
            className="absolute top-1 bottom-1 w-3 -ml-1.5 rounded bg-sky-400 border border-white/80"
            style={{ left: `${knobPct}%` }}
          />
        </div>

        <button
          type="button"
          onPointerDown={() => onHoldSteer(1)}
          onPointerUp={() => onHoldSteer(0)}
          onPointerLeave={() => onHoldSteer(0)}
          onPointerCancel={() => onHoldSteer(0)}
          title="Virer à droite (D / →)"
          className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 active:bg-sky-400 active:text-slate-950 border border-white/10 flex items-center justify-center text-slate-200 cursor-pointer shrink-0"
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Quick Action Row: Brake face au vent / Push Start */}
      <div className="mt-2 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onBrakeToWind}
          className={`flex-1 py-1 px-2 text-[11px] font-medium rounded-lg border flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            telemetry.brakingToWind
              ? 'bg-rose-500 text-white border-rose-400'
              : 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border-white/10'
          }`}
        >
          <OctagonX className="w-3.5 h-3.5" aria-hidden="true" />
          {telemetry.brakingToWind ? 'Arrêt vent debout' : 'Freiner (face vent)'}
        </button>

        <button
          type="button"
          onClick={onPushStart}
          title="Donner une impulsion de départ à la poussette"
          className="py-1 px-2.5 text-[11px] font-medium rounded-lg bg-slate-800/90 hover:bg-slate-700 text-emerald-300 border border-white/10 flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Play className="w-3 h-3" aria-hidden="true" />
          Relancer
        </button>
      </div>
    </aside>
  );
};
