import React from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { AutoReleaseConfig, SimTelemetry } from '../sim/types';

interface BalanceWidgetProps {
  telemetry: SimTelemetry;
  autoReleaseConfig: AutoReleaseConfig;
  drawerOpen: boolean;
  onRearmAutoRelease: () => void;
}

const SURFACE_LABELS: Record<SimTelemetry['surface'], string> = {
  sable_dur: 'Sable dur',
  sable_mou: 'Sable mou',
  bache: "Bâche d'eau",
  ridins: 'Ridins',
  mer: 'Mer',
  bitume: 'Bitume',
  herbe: 'Herbe',
};

export const BalanceWidget: React.FC<BalanceWidgetProps> = ({
  telemetry,
  autoReleaseConfig,
  drawerOpen,
  onRearmAutoRelease,
}) => {
  const absHeel = Math.abs(telemetry.heelDeg);
  const heelClamped = Math.max(-42, Math.min(42, telemetry.heelDeg));
  const totalLoad = Math.max(
    1,
    telemetry.loadFrontKg + telemetry.loadLeftKg + telemetry.loadRightKg,
  );

  const wheels = [
    { label: 'ARG', kg: telemetry.loadLeftKg },
    { label: 'AV', kg: telemetry.loadFrontKg },
    { label: 'ARD', kg: telemetry.loadRightKg },
  ];

  const nellyState = !autoReleaseConfig.enabled
    ? { text: 'OFF', cls: 'text-slate-400' }
    : telemetry.autoRelease.released
      ? { text: 'Largué', cls: 'text-rose-400' }
      : telemetry.autoRelease.alertActive
        ? { text: 'Alerte', cls: 'text-amber-400' }
        : { text: 'Armé', cls: 'text-emerald-400' };

  return (
    <aside
      aria-label="Équilibre châssis, charges roues et NELLY"
      style={{ right: drawerOpen ? 324 : 12 }}
      className="fixed bottom-3 z-10 w-[244px] bg-[#0b121e]/90 border border-white/12 rounded-xl p-2.5 text-slate-100 pointer-events-auto select-none transition-[right] duration-200"
    >
      <div className="flex items-center justify-between text-[10px] mb-1.5">
        <span className="font-semibold uppercase tracking-wider text-slate-400">
          Équilibre &amp; Appuis
        </span>
        <span className="text-sky-300 font-medium">{SURFACE_LABELS[telemetry.surface]}</span>
      </div>

      <div className="flex items-center gap-2.5">
        {/* Live Rear-View Tilting Land Yacht SVG */}
        <svg
          viewBox="0 0 92 64"
          className="w-[90px] h-[62px] shrink-0 rounded-lg bg-[#0d1829] border border-white/10"
          aria-label="Inclinaison arrière du char"
        >
          {/* Beach ground line */}
          <line x1="6" y1="52" x2="86" y2="52" stroke="rgba(226,200,152,0.45)" strokeWidth="1.5" />

          {/* Pivot around leeward wheel */}
          <g
            transform={
              heelClamped >= 0
                ? `rotate(${heelClamped} 68 50)`
                : `rotate(${heelClamped} 24 50)`
            }
          >
            {/* Rear fiberglass axle */}
            <path
              d={`M 24 47 Q 46 ${(41 - telemetry.axleFlexDeg * 0.6).toFixed(1)} 68 47`}
              fill="none"
              stroke="#94a3b8"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Left & Right Wheels */}
            <rect
              x="20"
              y="42"
              width="7"
              height="10"
              rx="2"
              fill={telemetry.loadLeftKg < 5 ? '#f43f5e' : '#cbd5e1'}
            />
            <rect
              x="65"
              y="42"
              width="7"
              height="10"
              rx="2"
              fill={telemetry.loadRightKg < 5 ? '#f43f5e' : '#cbd5e1'}
            />
            {/* Hull & Pilot & Mast */}
            <ellipse cx="46" cy="41" rx="7" ry="4" fill="#38bdf8" />
            <line
              x1="46"
              y1="38"
              x2="46"
              y2="8"
              stroke={
                absHeel >= autoReleaseConfig.limitDeg
                  ? '#f43f5e'
                  : absHeel >= autoReleaseConfig.alertDeg
                    ? '#f59e0b'
                    : '#f8fafc'
              }
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        </svg>

        {/* Live Heel + Axle Flex + 3-Wheel Vertical Ground Loads (kg) */}
        <div className="flex-1 min-w-0 space-y-1.5 text-[10px]">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Gîte châssis</span>
            <span
              className={`font-mono-tabular font-bold ${
                absHeel >= autoReleaseConfig.limitDeg
                  ? 'text-rose-400'
                  : absHeel >= autoReleaseConfig.alertDeg
                    ? 'text-amber-300'
                    : 'text-white'
              }`}
            >
              {absHeel.toFixed(1)}°
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Flex essieu</span>
            <span className="font-mono-tabular font-semibold text-slate-200">
              {Math.abs(telemetry.axleFlexDeg).toFixed(1)}°
            </span>
          </div>

          {/* 3-Wheel Load Bars (ARG / AV / ARD in kg!) */}
          <div className="grid grid-cols-3 gap-1 pt-0.5">
            {wheels.map((w) => {
              const pct = Math.min(100, Math.round((w.kg / (totalLoad * 0.7)) * 100));
              const lifted = w.kg < 4;
              return (
                <div key={w.label} className="text-center">
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden mb-0.5">
                    <div
                      className={`h-full transition-all duration-75 ${
                        lifted ? 'bg-rose-500' : w.kg < 16 ? 'bg-amber-400' : 'bg-sky-400'
                      }`}
                      style={{ width: `${Math.max(6, pct)}%` }}
                    />
                  </div>
                  <div className="text-[9px] text-slate-400 leading-none">{w.label}</div>
                  <div
                    className={`font-mono-tabular text-[10px] font-semibold leading-tight ${
                      lifted ? 'text-rose-400' : 'text-slate-200'
                    }`}
                  >
                    {Math.round(w.kg)}kg
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact NELLY Status Footer */}
      <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between gap-2 text-[10px]">
        <span className={`inline-flex items-center gap-1 font-semibold ${nellyState.cls}`}>
          {telemetry.autoRelease.released ? (
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
          ) : telemetry.autoRelease.alertActive ? (
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          ) : autoReleaseConfig.enabled ? (
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : null}
          NELLY {nellyState.text}
        </span>

        {telemetry.autoRelease.released ? (
          <button
            type="button"
            onClick={onRearmAutoRelease}
            className="px-2 py-0.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold cursor-pointer"
          >
            Réarmer
          </button>
        ) : (
          <span className="font-mono-tabular text-slate-400">
            Seuils {autoReleaseConfig.alertDeg}° / {autoReleaseConfig.limitDeg}°
          </span>
        )}
      </div>
    </aside>
  );
};
