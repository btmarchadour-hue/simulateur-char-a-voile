import React from 'react';
import {
  Camera,
  Compass,
  Home,
  MapPin,
  Music,
  Navigation,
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

export type ActivePanel = 'play' | 'spots' | 'garage';

interface TopBarProps {
  activePanel: ActivePanel;
  cameraMode: CameraMode;
  showWindField: boolean;
  showSailVectors: boolean;
  soundEnabled: boolean;
  spotifyOpen: boolean;
  spotifyActive: boolean;
  spotName: string;
  spotWindKts: number;
  onSelectPanel: (panel: ActivePanel) => void;
  onOpenWelcome: () => void;
  onSelectCamera: (cam: CameraMode) => void;
  onToggleWindField: () => void;
  onToggleSailVectors: () => void;
  onResetPosition: () => void;
  onToggleSound: () => void;
  onToggleSpotify: () => void;
  onSwitchToMobile: () => void;
  onSwitchToNovice: () => void;
  multiplayerRoomCode: string | null;
  multiplayerCount: number;
  onOpenRaceLobby: () => void;
  onOpenLeaderboard: () => void;
}

const CAMERA_VIEWS: Array<{ id: CameraMode; label: string }> = [
  { id: 'haute', label: 'Poursuite' },
  { id: 'char', label: 'Dynamique' },
  { id: 'pilote', label: 'Pilote' },
  { id: 'dessus', label: 'Dessus' },
  { id: 'atelier', label: '360°' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activePanel,
  cameraMode,
  showWindField,
  showSailVectors,
  soundEnabled,
  spotifyOpen,
  spotifyActive,
  spotName,
  spotWindKts,
  onSelectPanel,
  onOpenWelcome,
  onSelectCamera,
  onToggleWindField,
  onToggleSailVectors,
  onResetPosition,
  onToggleSound,
  onToggleSpotify,
  onSwitchToMobile,
  onSwitchToNovice,
  multiplayerRoomCode,
  multiplayerCount,
  onOpenRaceLobby,
  onOpenLeaderboard,
}) => {
  return (
    <header className="fixed top-0 left-0 right-0 z-20 pointer-events-none">
      {/* Strict 3-Zone Top Navigation Bar */}
      <div className="h-12 bg-[#0b121e]/95 border-b border-white/10 px-4 flex items-center justify-between gap-4 pointer-events-auto">
        {/* Zone 1: Club Brand Logo & Wordmark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onSelectPanel('play')}
            className="flex items-center gap-2 font-display text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer hover:text-sky-300 transition-colors"
          >
            <ClubLogo size={32} className="shrink-0" />
            <span>Char à Voile du Bout du Monde</span>
          </button>
          <span className="hidden xl:inline text-xs text-slate-400 whitespace-nowrap shrink-0">
            · {spotName} ({Math.round(spotWindKts)} kts)
          </span>
        </div>

        {/* Zone 2: Primary Navigation */}
        <nav aria-label="Navigation principale" className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenWelcome}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer text-slate-300 hover:text-white hover:bg-white/5 border border-transparent"
          >
            <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Accueil
          </button>
          <button
            type="button"
            onClick={() => onSelectPanel('play')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activePanel === 'play'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            Naviguer
          </button>
          <button
            type="button"
            onClick={() => onSelectPanel(activePanel === 'spots' ? 'play' : 'spots')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activePanel === 'spots'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Spots & Vent
          </button>
          <button
            type="button"
            onClick={() => onSelectPanel(activePanel === 'garage' ? 'play' : 'garage')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activePanel === 'garage'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Mon Ludic
          </button>
          <button
            type="button"
            onClick={onOpenRaceLobby}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              multiplayerRoomCode
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                : 'text-emerald-300 hover:text-white hover:bg-emerald-500/15 border border-emerald-400/25'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {multiplayerRoomCode
              ? `Course ${multiplayerRoomCode} (${multiplayerCount})`
              : 'Mode Course'}
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer text-amber-300 hover:text-white hover:bg-amber-500/15 border border-amber-400/25"
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Classement
          </button>
        </nav>

        {/* Zone 3: Single Primary CTA */}
        <div className="flex items-center shrink-0">
          {activePanel === 'play' ? (
            <button
              type="button"
              onClick={() => onSelectPanel('garage')}
              className="px-3.5 py-1.5 rounded-md bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Personnaliser
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectPanel('play')}
              className="px-3.5 py-1.5 rounded-md bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Retour plage
            </button>
          )}
        </div>
      </div>

      {/* Slim Floating Camera Views & Quick Scene Bar */}
      <div className="mt-2.5 flex justify-center px-3 pointer-events-none">
        <div className="inline-flex items-center gap-1 bg-[#0b121e]/90 border border-white/12 rounded-xl px-2 py-1 pointer-events-auto">
          <Camera className="w-3.5 h-3.5 text-slate-400 ml-1 mr-0.5 shrink-0" aria-hidden="true" />
          {CAMERA_VIEWS.map((view) => (
            <button
              key={view.id}
              type="button"
              onClick={() => onSelectCamera(view.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                cameraMode === view.id
                  ? 'bg-sky-400 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-white/8'
              }`}
            >
              {view.label}
            </button>
          ))}

          <div className="w-px h-4 bg-white/12 mx-1 shrink-0" />

          <button
            type="button"
            onClick={onToggleWindField}
            title="Afficher ou masquer les courants d'air 3D sur la plage"
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showWindField
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <Wind className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Vent 3D
          </button>

          <button
            type="button"
            onClick={onToggleSailVectors}
            title="Afficher ou masquer les vecteurs de vent et de poussée sur la voile"
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showSailVectors
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Vecteurs voile
          </button>

          <button
            type="button"
            onClick={onResetPosition}
            title="Replacer le char sur la plage (R)"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Replacer le char"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Couper le son' : 'Activer le son du vent et des roues'}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
              soundEnabled
                ? 'text-sky-300 hover:bg-white/10'
                : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
            aria-label={soundEnabled ? 'Couper le son' : 'Activer le son'}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleSpotify}
            title="Ouvrir le lecteur Spotify (Spin Doctors & playlists du club)"
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              spotifyOpen || spotifyActive
                ? 'bg-[#1DB954]/20 text-emerald-300 border border-[#1DB954]/45'
                : 'text-slate-300 hover:text-white hover:bg-white/10 border border-transparent'
            }`}
          >
            <Music className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Musique
          </button>

          <div className="w-px h-4 bg-white/12 mx-1 shrink-0" />

          <button
            type="button"
            onClick={onSwitchToNovice}
            title="Ouvrir la version Découverte (ultra-simple avec démo guidée en voix off)"
            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-300 hover:text-white hover:bg-emerald-500/20 flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Découverte
          </button>

          <button
            type="button"
            onClick={onSwitchToMobile}
            title="Basculer vers l'interface épurée Version Mobile (tactile & gyroscope)"
            className="px-2 py-1 rounded-lg text-[11px] font-semibold text-sky-300 hover:text-white hover:bg-sky-500/20 flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Mobile
          </button>
        </div>
      </div>
    </header>
  );
};
