import React from 'react';
import { Check, Palette, Wind, X } from 'lucide-react';
import {
  HULL_COLOR_PALETTE,
  recommendSailSizeForWind,
  SAIL_COLOR_THEMES,
  SAIL_SIZE_LIST,
} from '../sim/catalog';
import type { SailSizeId, YachtCustomization } from '../sim/types';

interface GaragePanelProps {
  customization: YachtCustomization;
  currentWindKts: number;
  onChangeSailSize: (id: SailSizeId) => void;
  onChangeHullColor: (hex: string) => void;
  onChangeSailTheme: (themeId: string, primaryHex: string, accentHex: string) => void;
  onChangeSailNumber: (num: string) => void;
  onClose: () => void;
}

export const GaragePanel: React.FC<GaragePanelProps> = ({
  customization,
  currentWindKts,
  onChangeSailSize,
  onChangeHullColor,
  onChangeSailTheme,
  onChangeSailNumber,
  onClose,
}) => {
  const recommendedSail = recommendSailSizeForWind(currentWindKts);

  return (
    <aside
      aria-label="Personnalisation du char à voile"
      className="fixed top-[60px] right-3.5 bottom-3 z-20 w-[304px] overflow-y-auto bg-[#0b121e]/95 border border-white/15 rounded-2xl p-4 text-slate-100 flex flex-col gap-4 pointer-events-auto"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/10">
        <div>
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Palette className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            Mon Ludic · CVBM
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Seagull Ludic (inox · mât alu). Glissez pour tourner autour.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* 1. 4 Sail Sizes (2.5 / 3.5 / 4.5 / 6 m²) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Taille de voile
          </span>
          <span className="text-[11px] text-emerald-300 font-semibold flex items-center gap-1">
            <Wind className="w-3 h-3" aria-hidden="true" />
            Vent : {Math.round(currentWindKts)} kts
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {SAIL_SIZE_LIST.map((sail) => {
            const active = customization.sailSizeId === sail.id;
            const isRecommended = recommendedSail === sail.id;
            return (
              <button
                key={sail.id}
                type="button"
                onClick={() => onChangeSailSize(sail.id)}
                className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-400/20 border-sky-400 text-white'
                    : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display font-bold text-sm">{sail.label}</span>
                  {isRecommended && (
                    <span className="text-[10px] font-semibold text-emerald-300">
                      Idéale
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">{sail.windLabel}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Hull Color */}
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
          Couleur du siège &amp; garde-boue
        </div>
        <div className="flex flex-wrap gap-2">
          {HULL_COLOR_PALETTE.map((swatch) => {
            const selected =
              customization.hullColor.toLowerCase() === swatch.hex.toLowerCase();
            return (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => onChangeHullColor(swatch.hex)}
                title={swatch.label}
                aria-label={`Coque ${swatch.label}`}
                className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer ${
                  selected
                    ? 'border-sky-300 scale-110'
                    : 'border-white/25 hover:scale-105'
                }`}
                style={{ backgroundColor: swatch.hex }}
              >
                {selected && (
                  <Check
                    className={`w-4 h-4 ${
                      swatch.hex === '#f8fafc' || swatch.hex === '#eab308'
                        ? 'text-slate-950'
                        : 'text-white'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Sail Colors */}
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
          Couleurs de la voile
        </div>
        <div className="grid grid-cols-2 gap-2">
          {SAIL_COLOR_THEMES.map((theme) => {
            const selected = customization.sailThemeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() =>
                  onChangeSailTheme(theme.id, theme.primaryHex, theme.accentHex)
                }
                className={`p-2 rounded-xl border flex items-center gap-2 transition-colors cursor-pointer ${
                  selected
                    ? 'bg-sky-400/18 border-sky-400 text-white'
                    : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <span className="flex w-5 h-5 rounded-md overflow-hidden border border-white/20 shrink-0">
                  <span
                    className="w-1/2 h-full"
                    style={{ backgroundColor: theme.primaryHex }}
                  />
                  <span
                    className="w-1/2 h-full"
                    style={{ backgroundColor: theme.accentHex }}
                  />
                </span>
                <span className="text-[11px] font-semibold truncate">{theme.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Sail Number */}
      <div>
        <label
          htmlFor="sail-number-input"
          className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5"
        >
          Numéro dans la voile
        </label>
        <input
          id="sail-number-input"
          type="text"
          maxLength={9}
          value={customization.sailNumber}
          onChange={(e) => onChangeSailNumber(e.target.value.toUpperCase())}
          placeholder="FRA 44"
          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/15 focus:border-sky-400 focus:outline-none font-display font-bold tracking-wider text-sm text-white uppercase"
        />
        <p className="text-[10px] text-slate-400 mt-1">
          Affiché directement sur votre voile en 3D (ex. FRA 44, BRE 29).
        </p>
      </div>

      {/* Done CTA */}
      <div className="mt-auto pt-3 border-t border-white/10">
        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs cursor-pointer"
        >
          Valider et naviguer
        </button>
      </div>
    </aside>
  );
};
