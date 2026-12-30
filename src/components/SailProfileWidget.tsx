import React from 'react';
import { recommendSailSizeForWind, SAIL_SIZE_LIST } from '../sim/catalog';
import type { SailSizeId, SimTelemetry } from '../sim/types';

interface SailProfileWidgetProps {
  telemetry: SimTelemetry;
  sailSizeId: SailSizeId;
  onSelectSailSize: (id: SailSizeId) => void;
}

export const SailProfileWidget: React.FC<SailProfileWidgetProps> = ({
  telemetry,
  sailSizeId,
  onSelectSailSize,
}) => {
  const recommendedId = recommendSailSizeForWind(telemetry.trueWindKts);

  const flowBadge =
    telemetry.sailFlow === 'optimal'
      ? { label: 'Bien réglé', color: 'text-emerald-300' }
      : telemetry.sailFlow === 'faseye'
        ? { label: 'Trop ouvert (border)', color: 'text-amber-300' }
        : { label: 'Trop bordé (choquer)', color: 'text-rose-300' };

  // Sail visual boom angle in top-down mini SVG
  const boomSvgDeg = Math.max(-78, Math.min(78, telemetry.boomAngleDeg));
  const awSvgDeg = telemetry.apparentWindRelDeg;

  return (
    <aside
      aria-label="Réglage de voile et choix des 4 surfaces"
      className="w-[236px] bg-[#0b121e]/92 border border-white/12 rounded-xl p-3 text-slate-100 pointer-events-auto select-none"
    >
      {/* Top Row: Mini Sail Diagram + Plain-French Trim Feedback */}
      <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/10">
        <svg viewBox="0 0 80 80" className="w-12 h-12 shrink-0">
          <circle cx="40" cy="40" r="36" fill="#0f172a" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
          {/* Apparent wind direction arrow (Orange — unified with 3D cue & WindVaneGauge) */}
          <g transform={`rotate(${awSvgDeg} 40 40)`}>
            <line x1="40" y1="6" x2="40" y2="20" stroke="#fb923c" strokeWidth="2.5" strokeLinecap="round" />
            <polygon points="40,24 36,17 44,17" fill="#fb923c" />
          </g>
          {/* Hull axis */}
          <line x1="40" y1="22" x2="40" y2="62" stroke="rgba(255,255,255,0.3)" strokeWidth="2" />
          {/* Boom & Sail curve */}
          <g transform={`rotate(${-boomSvgDeg} 40 34)`}>
            <path
              d={`M40 34 Q${40 + (boomSvgDeg >= 0 ? -7 : 7)} 48 40 62`}
              fill="none"
              stroke={
                telemetry.sailFlow === 'optimal'
                  ? '#10b981'
                  : telemetry.sailFlow === 'faseye'
                    ? '#f59e0b'
                    : '#fb7185'
              }
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </g>
          <circle cx="40" cy="34" r="3" fill="#f8fafc" />
        </svg>

        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Réglage voile
          </div>
          <div className={`text-xs font-bold mt-0.5 ${flowBadge.color}`}>
            {flowBadge.label}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            {telemetry.assistSheet ? 'Écoute assistée' : 'Manuelle (Z/S ou ↑/↓)'}
          </div>
        </div>
      </div>

      {/* Bottom Row: Instant 4-Sail Picker (2.5 / 3.5 / 4.5 / 6 m²) */}
      <div className="mt-2.5">
        <div className="flex items-center justify-between text-[10px] mb-1.5">
          <span className="font-semibold uppercase tracking-wider text-slate-400">
            Voile (m²)
          </span>
          <span className="text-sky-300 font-medium">
            Conseillée : {recommendedId === '6.0' ? '6' : recommendedId} m²
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {SAIL_SIZE_LIST.map((sail) => {
            const active = sailSizeId === sail.id;
            const isRec = recommendedId === sail.id;
            return (
              <button
                key={sail.id}
                type="button"
                onClick={() => onSelectSailSize(sail.id)}
                title={`${sail.label} · ${sail.windLabel}`}
                className={`relative py-1.5 rounded-lg text-xs font-bold font-mono-tabular transition-colors cursor-pointer border ${
                  active
                    ? 'bg-sky-400 text-slate-950 border-sky-300'
                    : isRec
                      ? 'bg-slate-800 text-emerald-300 border-emerald-400/50 hover:bg-slate-700'
                      : 'bg-slate-900 text-slate-300 border-white/10 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {sail.shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
