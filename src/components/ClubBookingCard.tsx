import React from 'react';
import { Compass, ExternalLink, MapPin, Wind } from 'lucide-react';

interface ClubBookingCardProps {
  windKts?: number;
  windDirLabel?: string;
  compact?: boolean;
  className?: string;
}

export const ClubBookingCard: React.FC<ClubBookingCardProps> = ({
  windKts,
  windDirLabel,
  compact = false,
  className = '',
}) => {
  return (
    <section
      aria-label="Venir rouler en vrai au CVBM Lestrevet"
      className={`rounded-xl border border-amber-400/25 bg-gradient-to-br from-[#131f33]/95 via-[#0f192a]/95 to-[#162338]/95 text-slate-100 ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      } ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-400">
            Passer du simulateur à la plage
          </p>
          <h3 className={`font-display font-bold text-white mt-0.5 ${compact ? 'text-sm' : 'text-base'}`}>
            Char à Voile du Bout du Monde · Lestrevet
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed mt-1">
            Retrouvez les Seagull Ludic en conditions réelles avec les moniteurs diplômés du CVBM sur 4 km de sable dur en baie de Douarnenez.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              Plage de Lestrevet · Plomodiern (29)
            </span>
            {typeof windKts === 'number' && Number.isFinite(windKts) && (
              <span className="inline-flex items-center gap-1 font-mono-tabular text-sky-300">
                <Wind className="w-3.5 h-3.5 shrink-0" />
                Vent Lestrevet : {Math.round(windKts)} nds{windDirLabel ? ` (${windDirLabel})` : ''}
              </span>
            )}
          </div>
        </div>

        <div className="flex sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
          <a
            href="https://www.charavoileduboutdumonde.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs px-3.5 py-2.5 min-h-[40px] transition-colors"
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>Réserver une séance</span>
            <ExternalLink className="w-3 h-3 shrink-0" />
          </a>
          <a
            href="mailto:charavoileduboutdumonde@gmail.com?subject=Demande%20s%C3%A9ance%20char%20%C3%A0%20voile%20CVBM%20Lestrevet"
            className="inline-flex items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/70 hover:bg-slate-800 text-slate-200 font-semibold text-[11px] px-3 py-2 min-h-[36px] transition-colors"
          >
            Contacter le club
          </a>
        </div>
      </div>
    </section>
  );
};
