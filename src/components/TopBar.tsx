import React from 'react';
import {
  Camera,
  Compass,
  GraduationCap,
  Home,
  MapPin,
  Music,
  Palette,
  RotateCcw,
  Smartphone,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import type { CameraMode } from '../sim/types';
import { ClubLogo } from './ClubLogo';
import { PWAInstallButton } from './PWAInstallButton';

export type ActivePanel = 'play' | 'spots' | 'garage';

interface TopBarProps {
  activePanel: ActivePanel;
  cameraMode: CameraMode;
  showWindField: boolean;
  soundEnabled: boolean;
  spotifyOpen: boolean;
  spotifyActive: boolean;
  spotName: string;
  spotWindKts: number;
  multiplayerRoomCode: string | null;
  multiplayerCount: number;
  onSelectPanel: (panel: ActivePanel) => void;
  onOpenWelcome: () => void;
  onSelectCamera: (cam: CameraMode) => void;
  onToggleWindField: () => void;
  onResetPosition: () => void;
  onToggleSound: () => void;
  onToggleSpotify: () => void;
  onSwitchToMobile: () => void;
  onSwitchToNovice: () => void;
  onOpenRaceLobby: () => void;
  onOpenLeaderboard: () => void;
}

const CAMERAS: Array<{ id: CameraMode; label: string }> = [
  { id: 'haute', label: 'Suivi' },
  { id: 'char', label: 'Dynamique' },
  { id: 'pilote', label: 'Pilote' },
  { id: 'dessus', label: 'Dessus' },
  { id: 'atelier', label: '360°' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activePanel,
  cameraMode,
  showWindField,
  soundEnabled,
  spotifyOpen,
  spotifyActive,
  spotName,
  spotWindKts,
  multiplayerRoomCode,
  multiplayerCount,
  onSelectPanel,
  onOpenWelcome,
  onSelectCamera,
  onToggleWindField,
  onResetPosition,
  onToggleSound,
  onToggleSpotify,
  onSwitchToMobile,
  onSwitchToNovice,
  onOpenRaceLobby,
  onOpenLeaderboard,
}) => {
  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-20 h-12 bg-[#0b121e]/94 border-b border-white/10 px-3 flex items-center justify-between gap-2 text-slate-100 pointer-events-auto select-none">
        {/* Left: Brand Identity */}
        <button
          type="button"
          onClick={onOpenWelcome}
          title="Revenir au menu Plage & Club"
          className="flex items-center gap-2 min-w-0 cursor-pointer group shrink-0"
        >
          <ClubLogo size={32} variant="mark" />
          <div className="hidden xl:flex flex-col leading-tight text-left min-w-0">
            <span className="font-display text-xs font-bold tracking-tight text-white group-hover:text-sky-300 transition-colors truncate">
              Char à Voile du Bout du Monde
            </span>
            <span className="text-[10px] text-slate-400 truncate">
              {spotName} · {Math.round(spotWindKts)} nds
            </span>
          </div>
        </button>

        {/* Center: Primary Navigation Tabs */}
        <nav aria-label="Navigation principale" className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={onOpenWelcome}
            className="h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap bg-slate-800/75 text-slate-200 hover:bg-slate-700 hover:text-white border border-white/8"
            title="Ouvrir le menu Plage & Club"
          >
            <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Menu</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPanel('play')}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activePanel === 'play'
                ? 'bg-sky-400 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white hover:bg-white/6'
            }`}
          >
            <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Plage</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPanel('spots')}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activePanel === 'spots'
                ? 'bg-sky-400 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white hover:bg-white/6'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Spots &amp; Vent</span>
            <span className="md:hidden">Spots</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPanel('garage')}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activePanel === 'garage'
                ? 'bg-sky-400 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white hover:bg-white/6'
            }`}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Mon Ludic</span>
            <span className="md:hidden">Char</span>
          </button>

          <button
            type="button"
            onClick={onOpenRaceLobby}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap border ${
              multiplayerRoomCode
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45'
                : 'bg-emerald-500/10 text-emerald-300 border-emerald-400/25 hover:bg-emerald-500/20 hover:text-emerald-100'
            }`}
            title="Créer ou rejoindre une course multijoueur"
          >
            <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {multiplayerRoomCode
                ? `Salon ${multiplayerRoomCode} (${multiplayerCount})`
                : 'Multijoueur'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap border bg-amber-500/10 text-amber-200 border-amber-400/25 hover:bg-amber-500/20 hover:text-amber-100"
            title="Classement du Club et Défi du Jour"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">Classement</span>
          </button>
        </nav>

        {/* Right: Mode Bridges & Audio */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Couper le son' : 'Activer le son du vent et des roues'}
            aria-label={soundEnabled ? 'Couper le son' : 'Activer le son'}
            className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              soundEnabled
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-white hover:bg-white/6'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleSpotify}
            title="Musique · Lecteur Spotify"
            aria-label="Lecteur Spotify"
            className={`h-8 px-2 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              spotifyOpen || spotifyActive
                ? 'bg-[#1DB954]/22 text-[#1DB954] border border-[#1DB954]/45'
                : 'text-slate-300 hover:text-white hover:bg-white/6'
            }`}
          >
            <Music className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline">Musique</span>
          </button>

          <PWAInstallButton compact className="hidden lg:inline-flex" />

          <div className="w-px h-4 bg-white/12 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onSwitchToNovice}
            title="Passer en Mode École (cours guidés débutants)"
            className="h-8 px-2.5 rounded-lg text-xs font-semibold bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/35 text-emerald-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <GraduationCap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Mode École</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToMobile}
            title="Affichage tactile Mobile"
            className="h-8 px-2 rounded-lg text-xs font-semibold bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-slate-200 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">Mobile</span>
          </button>
        </div>
      </header>

      {/* Slim Floating Camera & Quick Tools Bar (centered cleanly at top-[54px] — alerts sit below at top-[98px]) */}
      <div className="fixed top-[54px] left-1/2 -translate-x-1/2 z-15 pointer-events-auto select-none">
        <div className="flex items-center gap-1 bg-[#0b121e]/88 border border-white/12 rounded-xl px-1.5 py-1 text-slate-100 shadow-lg">
          <div className="flex items-center gap-0.5" role="group" aria-label="Angles de caméra">
            <Camera className="w-3.5 h-3.5 text-slate-400 mx-1 shrink-0" aria-hidden="true" />
            {CAMERAS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSelectCamera(cam.id)}
                title={`Vue ${cam.label} (touche V pour changer)`}
                className={`px-2 py-1 text-[11px] font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  cameraMode === cam.id
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-white/6'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>

          <div className="w-px h-4 bg-white/12 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleWindField}
            title="Afficher ou masquer les flux de vent 3D"
            className={`px-2 py-1 text-[11px] font-medium rounded-lg flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
              showWindField
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/35'
                : 'text-slate-400 hover:text-white hover:bg-white/6'
            }`}
          >
            <Wind className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Vent 3D</span>
          </button>

          <button
            type="button"
            onClick={onResetPosition}
            title="Replacer le char sur la ligne de départ (touche R)"
            className="px-2 py-1 text-[11px] font-medium rounded-lg text-slate-300 hover:text-white hover:bg-white/8 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Replacer</span>
          </button>
        </div>
      </div>
    </>
  );
};
