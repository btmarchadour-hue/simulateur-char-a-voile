import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { getWindSpeedHex, WIND_COLOR_STOPS } from '../sim/physics';

interface WindScaleLegendProps {
  currentWindKts: number;
  showWindField: boolean;
  onToggleWindField: () => void;
}

const MIN_KTS = WIND_COLOR_STOPS[0].kts; // 5
const MAX_KTS = WIND_COLOR_STOPS[WIND_COLOR_STOPS.length - 1].kts; // 26

const DISPLAY_TICKS = [
  { kts: 5, label: '5', color: '#d4f1ff' },
  { kts: 10, label: '10', color: '#38bdf8' },
  { kts: 15, label: '15', color: '#4ade80' },
  { kts: 20, label: '20', color: '#fbbf24' },
  { kts: 26, label: '26+', color: '#f87171' },
];

export const WindScaleLegend: React.FC<WindScaleLegendProps> = ({
  currentWindKts,
  showWindField,
  onToggleWindField,
}) => {
  const clampedKts = Math.max(MIN_KTS, Math.min(MAX_KTS, currentWindKts));
  // 0% at left (MIN_KTS), 100% at right (MAX_KTS)
  const markerLeftPct = ((clampedKts - MIN_KTS) / (MAX_KTS - MIN_KTS)) * 100;
  const activeHex = getWindSpeedHex(currentWindKts);

  // Exact left-to-right CSS gradient matching WIND_COLOR_STOPS
  const gradientCss =
    'linear-gradient(to right, #d4f1ff 0%, #38bdf8 23.8%, #22c55e 47.6%, #f59e0b 71.4%, #ef4444 100%)';

  return (
    <aside
      aria-label="Code couleur de la force du vent en nœuds"
      className="w-[236px] bg-[#0b121e]/92 border border-white/12 rounded-xl px-3 py-2 text-slate-100 pointer-events-auto select-none"
    >
      {/* Compact Header: Title + Live Local Speed + 3D Wind Arrows Toggle */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
          Échelle vent 3D
        </span>
        <div className="flex items-center gap-2">
          <span
            className="font-mono-tabular text-[11px] font-bold"
            style={{ color: activeHex }}
          >
            {currentWindKts.toFixed(0)} nds
          </span>
          <button
            type="button"
            onClick={onToggleWindField}
            title={showWindField ? 'Masquer les flèches de vent 3D' : 'Afficher les flèches de vent 3D'}
            aria-label={showWindField ? 'Masquer les flèches de vent 3D' : 'Afficher les flèches de vent 3D'}
            className={`p-0.5 rounded cursor-pointer transition-colors ${
              showWindField
                ? 'text-sky-300 hover:text-white'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {showWindField ? (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Horizontal Color Bar + Live Marker */}
      <div
        className={`transition-opacity duration-150 ${
          showWindField ? 'opacity-100' : 'opacity-45'
        }`}
      >
        <div className="relative h-2.5 w-full rounded-sm overflow-visible">
          <div
            className="w-full h-full rounded-sm border border-white/15"
            style={{ background: gradientCss }}
          />
          <div
            className="absolute -top-1 -bottom-1 w-[3px] rounded-xs bg-white shadow-[0_0_4px_rgba(0,0,0,0.95)] transition-[left] duration-150"
            style={{ left: `calc(${markerLeftPct}% - 1.5px)` }}
          />
        </div>

        <div className="mt-1 flex items-center justify-between text-[9px] font-mono-tabular font-bold">
          {DISPLAY_TICKS.map((tick) => (
            <span key={tick.kts} style={{ color: tick.color }}>
              {tick.label}
            </span>
          ))}
        </div>
      </div>
    </aside>
  );
};
