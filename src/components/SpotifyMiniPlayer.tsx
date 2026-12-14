import React, { useEffect, useState } from 'react';
import { ChevronDown, Link2, Music, Power, RotateCcw } from 'lucide-react';

export type SpotifyEntityType = 'track' | 'album' | 'playlist' | 'artist';

export interface SpotifyTarget {
  type: SpotifyEntityType;
  id: string;
  label: string;
}

const STORAGE_KEY = 'cvbm_spotify_target_v1';

export const SPOTIFY_PRESETS: SpotifyTarget[] = [
  {
    type: 'track',
    id: '4ePP9So5xRzspjLFVVbj90',
    label: 'Spin Doctors — Two Princes',
  },
  {
    type: 'artist',
    id: '31g5cibJfN5xNso5g4yn68',
    label: 'Spin Doctors · Top titres',
  },
];

/**
 * Strictly parses a public Spotify URL or URI into a validated embed target.
 * Accepts https://open.spotify.com/[intl-xx/](track|album|playlist|artist)/<id>
 * or spotify:(track|album|playlist|artist):<id>.
 */
export function parseSpotifyInput(raw: string): SpotifyTarget | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const uriMatch = /^spotify:(track|album|playlist|artist):([A-Za-z0-9]{10,32})$/.exec(trimmed);
  if (uriMatch) {
    return {
      type: uriMatch[1] as SpotifyEntityType,
      id: uriMatch[2],
      label: 'Playlist / Titre personnalisé',
    };
  }

  try {
    const url = new URL(trimmed);
    if (url.hostname !== 'open.spotify.com' && url.hostname !== 'play.spotify.com') {
      return null;
    }
    const parts = url.pathname
      .split('/')
      .filter(Boolean)
      .filter((seg) => !/^intl-[a-z]{2}(-[a-z]{2})?$/i.test(seg) && seg !== 'embed');
    if (parts.length < 2) return null;
    const [kind, id] = parts;
    if (
      (kind === 'track' || kind === 'album' || kind === 'playlist' || kind === 'artist') &&
      /^[A-Za-z0-9]{10,32}$/.test(id)
    ) {
      return {
        type: kind,
        id,
        label:
          kind === 'playlist'
            ? 'Playlist Spotify du club'
            : kind === 'album'
              ? 'Album Spotify'
              : kind === 'artist'
                ? 'Artiste Spotify'
                : 'Titre Spotify',
      };
    }
  } catch {
    return null;
  }

  return null;
}

function loadSavedTarget(): SpotifyTarget {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SpotifyTarget>;
      if (
        (parsed.type === 'track' ||
          parsed.type === 'album' ||
          parsed.type === 'playlist' ||
          parsed.type === 'artist') &&
        typeof parsed.id === 'string' &&
        /^[A-Za-z0-9]{10,32}$/.test(parsed.id)
      ) {
        return {
          type: parsed.type,
          id: parsed.id,
          label: typeof parsed.label === 'string' ? parsed.label : 'Spotify',
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return SPOTIFY_PRESETS[0];
}

interface SpotifyMiniPlayerProps {
  open: boolean;
  onOpen: () => void;
  onMinimize: () => void;
  onStopAndClose: () => void;
  activeSession: boolean;
}

export const SpotifyMiniPlayer: React.FC<SpotifyMiniPlayerProps> = ({
  open,
  onOpen,
  onMinimize,
  onStopAndClose,
  activeSession,
}) => {
  const [target, setTarget] = useState<SpotifyTarget>(() => loadSavedTarget());
  const [customUrl, setCustomUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [showCustomInput, setShowCustomInput] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
    } catch {
      // ignore storage quota errors
    }
  }, [target]);

  if (!activeSession && !open) {
    return null;
  }

  const embedUrl = `https://open.spotify.com/embed/${target.type}/${target.id}?utm_source=generator&theme=0`;
  const iframeHeight = target.type === 'track' ? 152 : 352;

  const handleApplyCustomUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseSpotifyInput(customUrl);
    if (!parsed) {
      setUrlError('Collez un lien Spotify valide (titre, album, artiste ou playlist).');
      return;
    }
    setUrlError(null);
    setTarget(parsed);
    setCustomUrl('');
    setShowCustomInput(false);
  };

  return (
    <>
      {/* Discreet minimized button so Spotify keeps playing seamlessly while sailing */}
      {activeSession && !open && (
        <button
          type="button"
          onClick={onOpen}
          title="Rouvrir le lecteur Spotify (lecture en cours)"
          aria-label="Rouvrir le lecteur Spotify"
          className="fixed left-3 z-30 min-h-[44px] px-3 rounded-xl bg-[#0b121e]/95 border border-[#1DB954]/60 text-white text-xs font-bold flex items-center gap-2 shadow-lg cursor-pointer hover:border-[#1DB954] transition-colors"
          style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <Music className="w-4 h-4 text-[#1DB954] shrink-0" aria-hidden="true" />
          <span className="max-w-[140px] truncate">{target.label}</span>
        </button>
      )}

      {/* Keep iframe mounted while activeSession is true so minimizing NEVER cuts the music */}
      <aside
        aria-label="Lecteur Spotify"
        aria-hidden={!open}
        className={`fixed right-3 z-40 w-[min(360px,calc(100vw-1.5rem))] rounded-2xl bg-[#0b121e]/96 border border-white/15 shadow-2xl text-white transition-all duration-200 ${
          open
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
        style={{
          top: 'max(4.5rem, calc(env(safe-area-inset-top) + 3.75rem))',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-[#1DB954]/20 border border-[#1DB954]/50 flex items-center justify-center shrink-0">
              <Music className="w-4 h-4 text-[#1DB954]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">Musique · Spotify</div>
              <div className="text-[10px] text-slate-400 truncate">{target.label}</div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onMinimize}
              title="Réduire en gardant la musique en fond"
              className="min-h-[36px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              Réduire
            </button>
            <button
              type="button"
              onClick={onStopAndClose}
              title="Fermer et arrêter le lecteur"
              aria-label="Fermer et arrêter le lecteur Spotify"
              className="min-h-[36px] min-w-[36px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 flex items-center justify-center cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Presets Row */}
        <div className="px-3.5 pt-2.5 pb-2 flex flex-wrap items-center gap-1.5">
          {SPOTIFY_PRESETS.map((preset) => {
            const selected = target.id === preset.id && target.type === preset.type;
            return (
              <button
                key={`${preset.type}-${preset.id}`}
                type="button"
                onClick={() => {
                  setTarget(preset);
                  setUrlError(null);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#1DB954]/20 border-[#1DB954]/60 text-emerald-200'
                    : 'bg-slate-900 border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                }`}
              >
                {preset.type === 'track' ? 'Two Princes' : 'Top Spin Doctors'}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setShowCustomInput((v) => !v);
              setUrlError(null);
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
              showCustomInput
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                : 'bg-slate-900 border-white/10 text-slate-300 hover:text-white hover:border-white/25'
            }`}
          >
            <Link2 className="w-3 h-3" aria-hidden="true" />
            Autre playlist
          </button>
        </div>

        {/* Custom Spotify Link Form */}
        {showCustomInput && (
          <form onSubmit={handleApplyCustomUrl} className="px-3.5 pb-2.5 space-y-1.5">
            <div className="flex gap-1.5">
              <input
                type="url"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://open.spotify.com/playlist/..."
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#1DB954] hover:bg-[#22d160] text-slate-950 text-xs font-bold cursor-pointer shrink-0"
              >
                Charger
              </button>
            </div>
            {urlError && <p className="text-[11px] text-amber-300">{urlError}</p>}
            {target.id !== SPOTIFY_PRESETS[0].id && (
              <button
                type="button"
                onClick={() => setTarget(SPOTIFY_PRESETS[0])}
                className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Revenir à Spin Doctors — Two Princes
              </button>
            )}
          </form>
        )}

        {/* Official Spotify Embed */}
        <div className="px-3 pb-3">
          <iframe
            key={embedUrl}
            title={`Lecteur Spotify — ${target.label}`}
            src={embedUrl}
            width="100%"
            height={iframeHeight}
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            className="rounded-xl bg-slate-950"
          />
          <p className="mt-1.5 text-[10px] text-slate-400 leading-snug">
            Cliquez sur <strong className="text-slate-200">Réduire</strong> pour naviguer avec la
            musique en fond. Connecté à Spotify, le titre joue en entier (sinon extrait de 30 s).
          </p>
        </div>
      </aside>
    </>
  );
};
