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
  { kts: 26, label: '26+', short: 'Rafale', color: '#f87171' },
  { kts: 20, label: '20', short: 'Frais', color: '#fbbf24' },
  { kts: 15, label: '15', short: 'Jolie', color: '#4ade80' },
  { kts: 10, label: '10', short: 'Brise', color: '#38bdf8' },
  { kts: 5, label: '5', short: 'Molle', color: '#d4f1ff' },
];

export const WindScaleLegend: React.FC<WindScaleLegendProps> = ({
  currentWindKts,
  showWindField,
  onToggleWindField,
}) => {
  const clampedKts = Math.max(MIN_KTS, Math.min(MAX_KTS, currentWindKts));
  // 0% at top (MAX_KTS), 100% at bottom (MIN_KTS)
  const markerTopPct = ((MAX_KTS - clampedKts) / (MAX_KTS - MIN_KTS)) * 100;
  const activeHex = getWindSpeedHex(currentWindKts);

  // Exact top-to-bottom CSS gradient matching WIND_COLOR_STOPS
  const gradientCss =
    'linear-gradient(to bottom, #ef4444 0%, #f59e0b 28.6%, #22c55e 52.4%, #38bdf8 76.2%, #d4f1ff 100%)';

  return (
    <aside
      aria-label="Code couleur de la force du vent en nœuds"
      className="fixed left-3.5 bottom-[164px] z-10 w-[86px] bg-[#0b121e]/92 border border-white/12 rounded-xl px-2 py-2 text-slate-100 pointer-events-auto select-none"
    >
      {/* Header + Visibility Toggle */}
      <div className="flex items-center justify-between gap-1 pb-1.5 mb-1.5 border-b border-white/10">
        <span className="text-[10px] font-bold tracking-wide text-slate-200 whitespace-nowrap">
          Vent <span className="text-slate-400 font-normal">kts</span>
        </span>
        <button
          type="button"
          onClick={onToggleWindField}
          title={showWindField ? 'Masquer les flèches de vent 3D' : 'Afficher les flèches de vent 3D'}
          className={`p-0.5 rounded cursor-pointer transition-colors ${
            showWindField
              ? 'text-sky-300 hover:text-white'
              : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          {showWindField ? (
            <Eye className="w-3 h-3" aria-hidden="true" />
          ) : (
            <EyeOff className="w-3 h-3" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Vertical Color Bar + Knot Scale + Live Yacht Wind Marker */}
      <div
        className={`relative flex items-stretch gap-2 transition-opacity duration-150 ${
          showWindField ? 'opacity-100' : 'opacity-45'
        }`}
      >
        {/* Continuous Meteo Gradient Rail */}
        <div className="relative w-3 h-[126px] rounded-sm shrink-0 overflow-visible">
          <div
            className="w-full h-full rounded-sm border border-white/15"
            style={{ background: gradientCss }}
          />
          {/* Live current-wind horizontal pointer on the color bar */}
          <div
            className="absolute -left-1 -right-1 h-[3px] rounded-xs bg-white shadow-[0_0_4px_rgba(0,0,0,0.9)] transition-[top] duration-150"
            style={{ top: `calc(${markerTopPct}% - 1.5px)` }}
          />
        </div>

        {/* Crisp Tabular Knot Labels */}
        <div className="flex-1 h-[126px] flex flex-col justify-between py-0">
          {DISPLAY_TICKS.map((tick) => (
            <div
              key={tick.kts}
              className="flex items-baseline justify-between gap-1 leading-none"
            >
              <span
                className="font-mono-tabular text-[10px] font-bold"
                style={{ color: tick.color }}
              >
                {tick.label}
              </span>
              <span className="text-[8.5px] text-slate-400 truncate">{tick.short}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Live Local Wind Speed Readout Matched to Arrow Color */}
      <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-between text-[10px]">
        <span className="text-slate-400">Ici</span>
        <span
          className="font-mono-tabular font-bold"
          style={{ color: activeHex }}
        >
          {currentWindKts.toFixed(0)} kts
        </span>
      </div>
    </aside>
  );
};
