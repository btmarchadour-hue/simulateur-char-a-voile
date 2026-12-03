import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Eye,
  EyeOff,
  MapPin,
  Mountain,
  RefreshCw,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import {
  FRENCH_SPOTS,
  recommendSailSizeForWind,
  SAND_TYPE_LIST,
  SPOT_BY_ID,
} from '../sim/catalog';
import { getWindSpeedHex } from '../sim/physics';
import { formatCompassCardinal } from '../sim/realWind';
import { SPOT_LANDSCAPE_SUMMARIES } from '../sim/spotScenery';
import type {
  CustomPanoramaSettings,
  SandType,
  SpotId,
  SpotLiveWeather,
} from '../sim/types';

interface SpotsModalProps {
  activeSpotId: SpotId;
  weatherMap: Record<SpotId, SpotLiveWeather>;
  loadingWeather: boolean;
  sandType: SandType;
  autoSandBySpot: boolean;
  usingTestBreeze: boolean;
  panoramasBySpot: Partial<Record<SpotId, CustomPanoramaSettings>>;
  panoramaStorageNotice: string | null;
  onSelectSpot: (spotId: SpotId) => void;
  onRefreshWeather: () => void;
  onSelectSand: (sand: SandType) => void;
  onToggleAutoSand: () => void;
  onToggleTestBreeze: () => void;
  onImportPanorama: (spotId: SpotId, dataUrl: string, fileName: string) => void;
  onUpdatePanorama: (
    spotId: SpotId,
    patch: Partial<Pick<CustomPanoramaSettings, 'rotationDeg' | 'horizonOffsetDeg' | 'hide3dReliefs'>>,
  ) => void;
  onClearPanorama: (spotId: SpotId) => void;
  onClose: () => void;
}

/**
 * Compresses a user-selected 360° or wide smartphone panorama in the browser
 * so it projects crisply in WebGL and stays lightweight for local persistence.
 */
async function compressPanoramaFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Fichier image vide.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Format d’image non reconnu.'));
      img.onload = () => {
        const maxW = 2048;
        const maxH = 1024;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        const scale = Math.min(1, maxW / Math.max(1, w), maxH / Math.max(1, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(rawUrl);
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const SpotsModal: React.FC<SpotsModalProps> = ({
  activeSpotId,
  weatherMap,
  loadingWeather,
  sandType,
  autoSandBySpot,
  usingTestBreeze,
  panoramasBySpot,
  panoramaStorageNotice,
  onSelectSpot,
  onRefreshWeather,
  onSelectSand,
  onToggleAutoSand,
  onToggleTestBreeze,
  onImportPanorama,
  onUpdatePanorama,
  onClearPanorama,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [importing, setImporting] = useState<boolean>(false);
  const [importError, setImportError] = useState<string | null>(null);

  const activeSpot = SPOT_BY_ID[activeSpotId];
  const activePanorama = panoramasBySpot[activeSpotId] ?? null;

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setImportError('Sélectionnez une image (JPG, PNG ou WebP).');
      return;
    }

    setImporting(true);
    setImportError(null);
    try {
      const dataUrl = await compressPanoramaFile(file);
      onImportPanorama(activeSpotId, dataUrl, file.name);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Erreur lors du chargement de la photo.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 bg-slate-950/65 flex items-center justify-center p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choix du spot, vent réel, paysage 3D et panorama 360°"
        className="w-full max-w-[700px] max-h-[88vh] overflow-y-auto bg-[#0b121e] border border-white/15 rounded-2xl p-5 text-slate-100"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-white/10">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <MapPin className="w-5 h-5 text-sky-400 shrink-0" aria-hidden="true" />
              Spots, Météo & Décor réel
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Choisissez une plage, profitez de ses reliefs 3D dédiés ou importez votre propre panorama 360°.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRefreshWeather}
              disabled={loadingWeather}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-white/10 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Actualiser
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 7 French Spots Grid */}
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Plages françaises (vent réel Open-Meteo)
            </span>
            <button
              type="button"
              onClick={onToggleTestBreeze}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                usingTestBreeze
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-slate-900 text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              {usingTestBreeze ? 'Brise test 14 kts active' : 'Forcer une brise 14 kts'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {FRENCH_SPOTS.map((spot) => {
              const w = weatherMap[spot.id];
              const isSelected = spot.id === activeSpotId;
              const recSail = recommendSailSizeForWind(w.windKts);
              const windHex = getWindSpeedHex(w.windKts);
              const hasPano = Boolean(panoramasBySpot[spot.id]);

              return (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => onSelectSpot(spot.id)}
                  className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-sky-500/15 border-sky-400'
                      : 'bg-slate-900/90 border-white/10 hover:border-white/25 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{spot.name}</span>
                        {hasPano && (
                          <span
                            title="Panorama 360° personnalisé actif"
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold shrink-0"
                          >
                            <Camera className="w-2.5 h-2.5" aria-hidden="true" />
                            360°
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {spot.region} ({spot.department})
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className="font-mono-tabular text-base font-bold leading-none"
                        style={{ color: windHex }}
                      >
                        {w.windKts.toFixed(0)} <span className="text-[11px]">kts</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 flex items-center justify-end gap-1">
                        <Compass className="w-3 h-3" aria-hidden="true" />
                        {formatCompassCardinal(w.windFromDeg)} · raf. {Math.round(w.gustsKts)}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 mt-1.5 line-clamp-1">
                    {spot.beachNote}
                  </p>

                  <div className="mt-2 pt-2 border-t border-white/8 flex items-center justify-between text-[11px]">
                    <span className="text-slate-300 flex items-center gap-1">
                      {w.atmosphere === 'squall_rain' ? (
                        <CloudRain className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                      ) : (
                        <Sun className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                      )}
                      {w.isLive ? `Direct ${w.updatedAtLabel}` : 'Météo estimée'}
                    </span>
                    <span className="text-emerald-300 font-semibold">
                      Voile conseillée : {recSail === '6.0' ? '6' : recSail} m²
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sand Quality Selector */}
        <div className="mt-5 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5">
              <Waves className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Type de sable
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleAutoSand}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                autoSandBySpot
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                  : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              {autoSandBySpot ? 'Jumelé au spot & météo (Auto)' : 'Choix manuel'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SAND_TYPE_LIST.map((sand) => {
              const active = sandType === sand.id;
              return (
                <button
                  key={sand.id}
                  type="button"
                  onClick={() => onSelectSand(sand.id)}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400/18 border-amber-300 text-white'
                      : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-bold">{sand.shortLabel}</div>
                  <div className="text-[10px] text-amber-300/90 font-medium mt-0.5">
                    {sand.speedNote}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1 leading-snug">
                    {sand.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Option 2 + Option 3: Per-Spot 3D Landscape & User 360° Panorama Importer */}
        <div className="mt-5 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5">
              <Mountain className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Décor réel : {activeSpot.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-sky-300 border border-sky-400/30 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Guide photo 360°
              {showGuide ? (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Built-in Option 2 landscape summary */}
          <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">
                  Reliefs 3D du site intégrés
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  {SPOT_LANDSCAPE_SUMMARIES[activeSpotId]}
                </p>
              </div>

              <div className="shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  onChange={handleFileSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  {importing
                    ? 'Préparation…'
                    : activePanorama
                      ? 'Changer le panorama 360°'
                      : 'Importer un panorama 360°'}
                </button>
              </div>
            </div>

            {importError && (
              <div className="mt-2.5 text-[11px] text-rose-300 bg-rose-950/50 border border-rose-400/30 rounded-lg px-2.5 py-1.5">
                {importError}
              </div>
            )}

            {panoramaStorageNotice && (
              <div className="mt-2.5 text-[11px] text-amber-200 bg-amber-950/40 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
                {panoramaStorageNotice}
              </div>
            )}

            {/* Active custom panorama alignment controls */}
            {activePanorama && (
              <div className="mt-3 pt-3 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={activePanorama.dataUrl}
                      alt={`Panorama ${activeSpot.name}`}
                      className="w-20 h-10 object-cover rounded-lg border border-white/20 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-emerald-300 truncate flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Panorama réel actif
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {activePanorama.fileName} · ajouté à {activePanorama.addedAtLabel}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onClearPanorama(activeSpotId)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/70 text-slate-300 hover:text-rose-200 border border-white/10 hover:border-rose-400/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Décor 3D seul
                  </button>
                </div>

                {/* Live Orientation & Horizon Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-300 font-medium">
                        Orientation (mer à gauche / dunes à droite)
                      </span>
                      <span className="font-mono-tabular text-sky-300 font-bold">
                        {Math.round(activePanorama.rotationDeg)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      step={1}
                      value={activePanorama.rotationDeg}
                      onChange={(e) =>
                        onUpdatePanorama(activeSpotId, {
                          rotationDeg: Number(e.target.value),
                        })
                      }
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-300 font-medium">
                        Hauteur d&apos;horizon
                      </span>
                      <span className="font-mono-tabular text-sky-300 font-bold">
                        {activePanorama.horizonOffsetDeg > 0 ? '+' : ''}
                        {activePanorama.horizonOffsetDeg.toFixed(1)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-10}
                      max={10}
                      step={0.5}
                      value={activePanorama.horizonOffsetDeg}
                      onChange={(e) =>
                        onUpdatePanorama(activeSpotId, {
                          horizonOffsetDeg: Number(e.target.value),
                        })
                      }
                      className="w-full accent-sky-400 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePanorama(activeSpotId, {
                        hide3dReliefs: !activePanorama.hide3dReliefs,
                      })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 cursor-pointer ${
                      activePanorama.hide3dReliefs
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                        : 'bg-slate-800 text-slate-300 border-white/10'
                    }`}
                  >
                    {activePanorama.hide3dReliefs ? (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {activePanorama.hide3dReliefs
                      ? 'Reliefs 3D masqués (photo seule à l’horizon)'
                      : 'Reliefs 3D affichés par-dessus la photo'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePanorama(activeSpotId, {
                        rotationDeg: 0,
                        horizonOffsetDeg: 0,
                      })
                    }
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    Centrer
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Built-in Step-by-Step User Capture Guide */}
          {showGuide && (
            <div className="mt-2.5 p-3.5 rounded-xl bg-sky-950/35 border border-sky-400/30 space-y-2.5">
              <div className="text-xs font-bold text-sky-200">
                Comment créer votre vrai panorama 360° de la plage en 2 minutes
              </div>
              <ol className="space-y-2 text-[11px] text-slate-300 leading-relaxed list-decimal list-inside">
                <li>
                  <span className="font-semibold text-white">Placez-vous au milieu de l&apos;estran à marée basse</span>{' '}
                  (dégagé de monde, par temps clair) pour capturer à la fois la mer, la côte et les reliefs en arrière-plan (ex. Ménez-Hom &amp; Pentrez à Lestrevet).
                </li>
                <li>
                  <span className="font-semibold text-white">Prenez une photo 360° (idéal) ou un panorama smartphone :</span>{' '}
                  avec une caméra 360° (Insta360 / Ricoh Theta), ou sur smartphone en mode{' '}
                  <span className="text-sky-200 font-medium">Photo Sphère / 360°</span> (appli gratuite{' '}
                  <em>Google Street View Studio / 360 Photo Cam / Panorama 360</em>), ou simplement le mode{' '}
                  <span className="text-sky-200 font-medium">Panorama</span> natif en faisant un tour complet bien à l&apos;horizontale.
                </li>
                <li>
                  <span className="font-semibold text-white">Importez le fichier JPG/PNG ci-dessus :</span>{' '}
                  le simulateur projette automatiquement l&apos;image à 360° autour de la plage 3D (les panoramas smartphone classiques sont fondus automatiquement avec le ciel).
                </li>
                <li>
                  <span className="font-semibold text-white">Calez l&apos;horizon en 10 secondes :</span>{' '}
                  tournez le curseur <em>Orientation</em> pour placer la mer de votre photo à gauche et la dune à droite, puis ajustez la <em>Hauteur d&apos;horizon</em>. Votre photo est mémorisée automatiquement pour ce spot sur votre appareil.
                </li>
              </ol>
            </div>
          )}
        </div>

        {/* Footer Confirm */}
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Wind className="w-4 h-4" aria-hidden="true" />
            Rouler sur ce spot
          </button>
        </div>
      </div>
    </div>
  );
};
