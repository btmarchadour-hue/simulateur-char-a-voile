import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Link2,
  ListMusic,
  LogIn,
  LogOut,
  Music,
  Power,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';

export type SpotifyEntityType = 'track' | 'album' | 'playlist' | 'artist';

export interface SpotifyTarget {
  type: SpotifyEntityType;
  id: string;
  label: string;
}

interface SpotifyUserProfile {
  id: string;
  displayName: string;
  product: string;
  avatarUrl: string | null;
}

interface SpotifyPlaylistItem {
  id: string;
  name: string;
  trackCount: number;
  imageUrl: string | null;
  ownerName: string;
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

function isTrustedOAuthOrigin(origin: string): boolean {
  return typeof window !== 'undefined' && origin === window.location.origin;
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
  onMinimize,
  onStopAndClose,
  activeSession,
}) => {
  const [target, setTarget] = useState<SpotifyTarget>(() => loadSavedTarget());
  const [customUrl, setCustomUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [showCustomInput, setShowCustomInput] = useState(false);

  // Spotify Account OAuth state
  const [oauthConfigured, setOauthConfigured] = useState<boolean>(true);
  const [connected, setConnected] = useState<boolean>(false);
  const [profile, setProfile] = useState<SpotifyUserProfile | null>(null);
  const [playlists, setPlaylists] = useState<SpotifyPlaylistItem[]>([]);
  const [loadingPlaylists, setLoadingPlaylists] = useState<boolean>(false);
  const [showPlaylists, setShowPlaylists] = useState<boolean>(false);
  const [connecting, setConnecting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [copiedCallback, setCopiedCallback] = useState<boolean>(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const fetchUserPlaylists = useCallback(async () => {
    setLoadingPlaylists(true);
    try {
      const resp = await fetch('/api/spotify/playlists', { credentials: 'include' });
      if (!resp.ok) {
        if (resp.status === 401) {
          setConnected(false);
          setProfile(null);
          setPlaylists([]);
        }
        return;
      }
      const data = (await resp.json()) as { playlists?: SpotifyPlaylistItem[] };
      setPlaylists(data.playlists || []);
    } catch {
      // ignore transient network errors
    } finally {
      setLoadingPlaylists(false);
    }
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/auth/spotify/status', { credentials: 'include' });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        configured?: boolean;
        connected?: boolean;
        profile?: SpotifyUserProfile | null;
      };
      setOauthConfigured(data.configured !== false);
      const isConn = Boolean(data.connected);
      setConnected(isConn);
      setProfile(data.profile ?? null);
      if (isConn) {
        setShowPlaylists(true);
        void fetchUserPlaylists();
      } else {
        setPlaylists([]);
      }
    } catch {
      // ignore on static hosts without backend
    }
  }, [fetchUserPlaylists]);

  useEffect(() => {
    if (open) {
      void refreshAuthStatus();
    }
  }, [open, refreshAuthStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(null);
        void refreshAuthStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(
          typeof event.data.error === 'string'
            ? event.data.error
            : 'Connexion Spotify annulée.',
        );
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [refreshAuthStatus, stopPolling]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
    } catch {
      // ignore storage quota errors
    }
  }, [target]);

  const handleConnectSpotify = async () => {
    setAuthError(null);
    setConnecting(true);
    try {
      const resp = await fetch('/api/auth/spotify/url', { credentials: 'include' });
      const data = (await resp.json()) as {
        url?: string;
        error?: string;
        configured?: boolean;
      };
      if (!resp.ok || !data.url) {
        if (data.configured === false) setOauthConfigured(false);
        setConnecting(false);
        setAuthError(
          data.error ||
            'Configurez SPOTIFY_CLIENT_ID et SPOTIFY_CLIENT_SECRET dans AI Studio (Settings > Secrets).',
        );
        return;
      }

      // Open Spotify's authorization URL directly in the popup (never a local route)
      const popup = window.open(data.url, 'spotify_oauth_popup', 'width=560,height=720');
      if (!popup) {
        setConnecting(false);
        setAuthError('Autorisez les fenêtres pop-up dans votre navigateur pour vous connecter.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        // Re-check status in case Spotify severed window.opener via COOP
        await refreshAuthStatus();
      }, 500);
    } catch {
      setConnecting(false);
      setAuthError('Impossible de joindre le serveur de connexion Spotify.');
    }
  };

  const handleLogoutSpotify = async () => {
    try {
      await fetch('/api/auth/spotify/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // ignore
    }
    setConnected(false);
    setProfile(null);
    setPlaylists([]);
    setShowPlaylists(false);
  };

  const handleCopyCallbackUrl = async () => {
    const callbackUrl = `${window.location.origin}/auth/callback`;
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopiedCallback(true);
      window.setTimeout(() => setCopiedCallback(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!activeSession && !open) {
    return null;
  }

  const embedUrl = `https://open.spotify.com/embed/${target.type}/${target.id}?utm_source=generator&theme=0`;
  const iframeHeight = target.type === 'track' ? 152 : 232;
  const callbackDisplayUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : '/auth/callback';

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
      {/* Keep iframe mounted while activeSession is true so minimizing NEVER cuts the music,
          while keeping ALL bottom/side driving controls 100% unobstructed */}
      <aside
        aria-label="Lecteur Spotify"
        aria-hidden={!open}
        className={`fixed left-1/2 -translate-x-1/2 z-40 w-[min(380px,calc(100vw-1.5rem))] max-h-[calc(100vh-9.5rem)] overflow-y-auto rounded-2xl bg-[#0b121e]/96 border border-white/15 shadow-2xl text-white transition-all duration-200 ${
          open
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 -translate-y-2 pointer-events-none'
        }`}
        style={{
          top: 'max(4.85rem, calc(env(safe-area-inset-top) + 4.1rem))',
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

        {/* Account & Personal Playlist Bar (Every user plays THEIR OWN Spotify account/playlist!) */}
        <div className="px-3.5 py-2.5 border-b border-white/10 bg-slate-950/60 space-y-2">
          {connected ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {profile?.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt=""
                    className="w-6 h-6 rounded-full object-cover border border-[#1DB954]/60 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[#1DB954]/25 border border-[#1DB954]/55 text-[#1DB954] text-[10px] font-bold flex items-center justify-center shrink-0">
                    {(profile?.displayName || 'S').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-emerald-200 truncate">
                    {profile?.displayName || 'Compte Spotify connecté'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {playlists.length} playlist{playlists.length > 1 ? 's' : ''} perso
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPlaylists((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
                    showPlaylists
                      ? 'bg-[#1DB954]/20 border-[#1DB954]/55 text-emerald-200'
                      : 'bg-slate-900 border-white/12 text-slate-200 hover:border-white/25'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
                  Mes playlists
                </button>
                <button
                  type="button"
                  onClick={handleLogoutSpotify}
                  title="Déconnecter mon compte Spotify"
                  aria-label="Déconnecter mon compte Spotify"
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : oauthConfigured ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-300">
                  Connectez votre propre compte Spotify :
                </span>
                <button
                  type="button"
                  onClick={handleConnectSpotify}
                  disabled={connecting}
                  className="px-3 py-1.5 rounded-lg bg-[#1DB954] hover:bg-[#22d160] disabled:opacity-60 text-slate-950 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  {connecting ? 'Connexion…' : 'Me connecter'}
                </button>
              </div>
              {authError && (
                <p className="rounded-lg bg-amber-500/12 border border-amber-400/35 px-2.5 py-1.5 text-[10px] text-amber-200">
                  {authError}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-300 leading-snug">
                  Écoutez votre propre Spotify en collant votre playlist ci-dessous :
                </span>
                <a
                  href="https://accounts.spotify.com/login?continue=https%3A%2F%2Fopen.spotify.com%2F"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg bg-[#1DB954] hover:bg-[#22d160] text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  Mon Spotify
                </a>
              </div>

              <form onSubmit={handleApplyCustomUrl} className="flex gap-1.5">
                <input
                  type="url"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="Collez le lien de votre playlist ou titre Spotify…"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#1DB954]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  OK
                </button>
              </form>
              {urlError && <p className="text-[11px] text-amber-300">{urlError}</p>}

              <details className="text-[10px] text-slate-400">
                <summary className="cursor-pointer hover:text-slate-200 select-none">
                  Synchro auto des playlists perso (config club)
                </summary>
                <div className="mt-1.5 rounded-lg bg-slate-900/90 border border-white/10 p-2 space-y-1.5 text-slate-300">
                  <p>
                    Pour afficher la liste des playlists de chaque joueur directement ici, ajoutez
                    <code className="text-sky-300 mx-1">SPOTIFY_CLIENT_ID</code> et
                    <code className="text-sky-300 mx-1">SPOTIFY_CLIENT_SECRET</code> dans AI Studio
                    (Settings &gt; Secrets) avec ce Redirect URI :
                  </p>
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 truncate px-1.5 py-1 rounded bg-slate-950 text-[10px] text-sky-300 border border-white/10">
                      {callbackDisplayUrl}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyCallbackUrl}
                      className="px-2 py-1 rounded bg-slate-800 border border-white/15 text-[10px] font-semibold text-white flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedCallback ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                          Copié
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          Copier
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </details>
            </div>
          )}

          {/* Connected User Personal Playlists Picker */}
          {connected && showPlaylists && (
            <div className="mt-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Vos playlists Spotify
                </span>
                <button
                  type="button"
                  onClick={() => void fetchUserPlaylists()}
                  disabled={loadingPlaylists}
                  className="text-[10px] text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${loadingPlaylists ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Actualiser
                </button>
              </div>

              {loadingPlaylists && playlists.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-2">Chargement de vos playlists…</p>
              ) : playlists.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-1.5">
                  Aucune playlist trouvée sur ce compte.
                </p>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                  {playlists.map((pl) => {
                    const isSelected = target.type === 'playlist' && target.id === pl.id;
                    return (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          setTarget({
                            type: 'playlist',
                            id: pl.id,
                            label: pl.name,
                          });
                          setShowPlaylists(false);
                        }}
                        className={`w-full px-2 py-1.5 rounded-lg border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#1DB954]/20 border-[#1DB954]/60 text-emerald-100'
                            : 'bg-slate-900/90 border-white/8 text-slate-200 hover:border-white/25 hover:bg-slate-800/80'
                        }`}
                      >
                        {pl.imageUrl ? (
                          <img
                            src={pl.imageUrl}
                            alt=""
                            className="w-7 h-7 rounded object-cover shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span className="w-7 h-7 rounded bg-slate-800 flex items-center justify-center shrink-0">
                            <Music className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-semibold truncate">{pl.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {pl.trackCount} titres
                            {pl.ownerName ? ` · ${pl.ownerName}` : ''}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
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

          {oauthConfigured && (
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
              Lien Spotify
            </button>
          )}
        </div>

        {/* Custom Spotify Link Form (when OAuth mode is active & user toggles Lien Spotify) */}
        {oauthConfigured && showCustomInput && (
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
            Cliquez sur <strong className="text-slate-200">Réduire</strong> pour piloter sans
            gêner les commandes : le bouton <strong className="text-[#1DB954]">Musique</strong>{' '}
            en haut permet de rouvrir le lecteur.
          </p>
        </div>
      </aside>
    </>
  );
};
