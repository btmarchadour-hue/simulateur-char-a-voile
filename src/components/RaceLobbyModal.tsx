import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Flag,
  Globe,
  Lock,
  LogOut,
  MessageCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Users,
  Wind,
  X,
} from 'lucide-react';
import { FRENCH_SPOTS, SPOT_BY_ID } from '../sim/catalog';
import {
  QUICK_CHAT_PRESETS,
  type MultiplayerRoomSettings,
  type MultiplayerTransportKind,
  type PublicRoomSummary,
  type RaceRoomSnapshot,
  sanitizeRoomCode,
} from '../sim/multiplayerTypes';

interface RaceLobbyModalProps {
  pilotName: string;
  initialJoinCode: string;
  room: RaceRoomSnapshot | null;
  localPlayerId: string | null;
  connecting: boolean;
  transport: MultiplayerTransportKind;
  error: string | null;
  publicRooms: PublicRoomSummary[];
  loadingPublicRooms: boolean;
  onRefreshPublicRooms: () => void;
  syncedNowMs: () => number;
  onChangePilotName: (name: string) => void;
  onCreateRoom: (isPublic: boolean) => void;
  onJoinRoom: (code: string) => void;
  onUpdateSettings: (partial: Partial<MultiplayerRoomSettings>) => void;
  onSetWaitTimer: (waitSec: number | null) => void;
  onExtendWaitTimer: (extraSec?: number) => void;
  onToggleReady: (ready: boolean) => void;
  onSendChat: (text: string) => void;
  onStartRace: (force?: boolean) => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

function formatWaitClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}:${String(rem).padStart(2, '0')}` : `${rem} s`;
}

function formatCourseLabel(mode: MultiplayerRoomSettings['courseMode']): string {
  if (mode === 'test_2') return 'Test 2 bouées';
  if (mode === 'test_3') return 'Test 3 bouées';
  if (mode === 'triangle') return 'Triangle';
  if (mode === 'isrr_banane') return 'Banane ISRR';
  if (mode === 'isrr_trapeze') return 'Trapèze ISRR';
  return 'Banane';
}

export const RaceLobbyModal: React.FC<RaceLobbyModalProps> = ({
  pilotName,
  initialJoinCode,
  room,
  localPlayerId,
  connecting,
  transport,
  error,
  publicRooms,
  loadingPublicRooms,
  onRefreshPublicRooms,
  syncedNowMs,
  onChangePilotName,
  onCreateRoom,
  onJoinRoom,
  onUpdateSettings,
  onSetWaitTimer,
  onExtendWaitTimer,
  onToggleReady,
  onSendChat,
  onStartRace,
  onReturnToLobby,
  onLeaveRoom,
  onClose,
}) => {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [createIsPublic, setCreateIsPublic] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [waitRemSec, setWaitRemSec] = useState<number>(0);
  const [confirmInterrupt, setConfirmInterrupt] = useState(false);

  useEffect(() => {
    if (initialJoinCode) setJoinCode(initialJoinCode);
  }, [initialJoinCode]);

  useEffect(() => {
    setConfirmInterrupt(false);
  }, [room?.phase, room?.code]);

  useEffect(() => {
    if (!room || room.phase !== 'lobby' || !room.waitEndsAtMs) {
      setWaitRemSec(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, (room.waitEndsAtMs! - syncedNowMs()) / 1000);
      setWaitRemSec(rem);
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [room?.phase, room?.waitEndsAtMs, syncedNowMs]);

  const isHost = Boolean(room && localPlayerId && room.hostId === localPlayerId);
  const hostPlayer = room?.players.find((p) => p.id === room.hostId);
  const localPlayer = room?.players.find((p) => p.id === localPlayerId) ?? null;
  const activeSpot = room ? SPOT_BY_ID[room.settings.spotId as keyof typeof SPOT_BY_ID] : null;
  const playerCount = room?.players.length ?? 0;
  const connectedPlayers = room?.players.filter((p) => p.connected !== false) ?? [];
  const readyCount = connectedPlayers.filter((p) => p.ready).length;
  const allReady = connectedPlayers.length >= 2 && readyCount === connectedPlayers.length;
  const isRaceActive = room?.phase === 'running' || room?.phase === 'countdown';
  const heatNumber = room?.heatNumber ?? 1;
  const recentChats = (room?.chatMessages ?? []).slice(-4);

  const buildInviteUrl = (code: string): string => {
    const url = new URL(window.location.href);
    url.searchParams.set('course', code);
    return url.toString();
  };

  const handleCopyInvite = async () => {
    if (!room) return;
    const url = buildInviteUrl(room.code);
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Course Char à Voile · Salon ${room.code}`,
          text: `Rejoins ma course de char à voile ! Code : ${room.code}`,
          url,
        });
        return;
      }
    } catch {
      // Fall back to clipboard copy
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Clipboard blocked in iframe
    }
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const waitTotalSec = Math.max(15, room?.settings.waitDurationSec || 60);
  const waitProgressPct =
    room?.waitEndsAtMs && waitRemSec > 0
      ? Math.max(0, Math.min(100, (waitRemSec / waitTotalSec) * 100))
      : 0;

  const lastEventText = (() => {
    const ev = room?.lastEvent;
    if (!ev) return null;
    if (ev.kind === 'all_ready') {
      return 'Tous les pilotes sont prêts pour le départ !';
    }
    if (ev.kind === 'ready' && ev.actorName) {
      return `${ev.actorName} est prêt sur la grille`;
    }
    if (ev.kind === 'joined' && ev.actorName) {
      return `${ev.actorName} vient de rejoindre le salon`;
    }
    if (ev.kind === 'left' && ev.actorName) {
      return `${ev.actorName} a quitté le salon`;
    }
    if (ev.kind === 'wait_extended') {
      return 'Temps d’attente prolongé pour laisser les retardataires arriver';
    }
    if (ev.kind === 'waiting_more') {
      return 'En attente d’autres pilotes ou lancement manuel';
    }
    return null;
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 overflow-y-auto"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#0b121e] border border-white/15 shadow-2xl text-slate-100 my-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shrink-0">
              <Flag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold tracking-tight text-white truncate">
                Mode Course Multijoueur
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {room
                  ? `Salon ${room.code} · Manche ${heatNumber} · ${playerCount} ${playerCount > 1 ? 'pilotes' : 'pilote'}`
                  : 'Roulez ensemble sur la même plage, PC ou smartphone'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {error}
            </div>
          )}

          {/* Reconnecting banner while keeping session alive */}
          {room && connecting && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-400/35 px-3.5 py-2 text-xs font-semibold text-amber-200">
              Reconnexion au salon {room.code} en cours…
            </div>
          )}

          {/* Pilot Nickname, Live Public Rooms, Create & Join by Code (when not in a room) */}
          {!room && (
            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Ton prénom / pseudo sur la voile
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={pilotName}
                  onChange={(e) => onChangePilotName(e.target.value)}
                  placeholder="Ex. Jérôme, Benoît..."
                  className="w-full h-11 rounded-xl bg-slate-900 border border-white/15 px-3.5 text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              {/* Live Public Club Rooms Directory (1-tap join!) */}
              <div className="rounded-xl bg-sky-500/8 border border-sky-400/25 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                    Salons publics en direct ({publicRooms.length})
                  </div>
                  <button
                    type="button"
                    onClick={onRefreshPublicRooms}
                    disabled={loadingPublicRooms}
                    aria-label="Actualiser les salons"
                    className="h-7 px-2 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${loadingPublicRooms ? 'animate-spin' : ''}`}
                    />
                    Actualiser
                  </button>
                </div>

                {publicRooms.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Aucun salon public ouvert pour l’instant — crée le tien ci-dessous ou saisis un
                    code privé.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {publicRooms.map((pr) => {
                      const spot = SPOT_BY_ID[pr.spotId as keyof typeof SPOT_BY_ID];
                      const inLobby = pr.phase === 'lobby';
                      return (
                        <div
                          key={pr.code}
                          className="flex items-center justify-between gap-2 rounded-xl bg-slate-900/90 border border-white/10 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-black tracking-wider text-sky-300">
                                {pr.code}
                              </span>
                              <span className="text-xs font-bold text-white truncate">
                                {spot?.name ?? pr.spotId}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  inLobby
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {inLobby ? 'Sur la grille' : `Manche ${pr.heatNumber}`}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {pr.hostName} · {formatCourseLabel(pr.courseMode)} · {pr.laps}T ·{' '}
                              {pr.windKts} nds · {pr.playerCount}/{pr.maxPlayers} pilotes
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={connecting || pr.playerCount >= pr.maxPlayers}
                            onClick={() => onJoinRoom(pr.code)}
                            className="shrink-0 h-9 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-extrabold text-xs cursor-pointer"
                          >
                            Rejoindre
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Create a new race room */}
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-white">Créer une nouvelle course</div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Tu arrives sur la plage en place #1 de la grille et tu lances le départ quand
                      tout le monde est prêt.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCreateIsPublic(true)}
                    className={`h-9 rounded-lg text-xs font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      createIsPublic
                        ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                        : 'bg-slate-950/70 border-white/12 text-slate-400'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Salon public
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateIsPublic(false)}
                    className={`h-9 rounded-lg text-xs font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      !createIsPublic
                        ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                        : 'bg-slate-950/70 border-white/12 text-slate-400'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Salon privé (code)
                  </button>
                </div>

                <button
                  type="button"
                  disabled={connecting}
                  onClick={() => onCreateRoom(createIsPublic)}
                  className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  {connecting ? 'Création du salon...' : 'Créer un salon de course'}
                </button>
              </div>

              {/* Join existing race room by code */}
              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3.5 space-y-2.5">
                <div className="text-sm font-bold text-white">Rejoindre par code</div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(sanitizeRoomCode(e.target.value))}
                    placeholder="CODE (ex. CVBM)"
                    className="flex-1 min-w-0 h-12 rounded-xl bg-slate-950 border border-white/15 px-3 text-center font-mono text-base sm:text-lg font-extrabold tracking-[0.2em] text-sky-300 uppercase placeholder:tracking-normal placeholder:text-xs placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    disabled={connecting || joinCode.length < 3}
                    onClick={() => onJoinRoom(joinCode)}
                    className="shrink-0 h-12 px-4 sm:px-5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm transition active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  >
                    {connecting ? '...' : 'Rejoindre'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Active Room View */}
          {room && (
            <div className="space-y-3.5">
              {/* Room Code, Visibility, Heat & 1-Tap Invite Share */}
              <div className="rounded-xl bg-slate-900 border border-sky-400/30 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-sky-300">
                      <span>Code du salon</span>
                      <span className="px-1.5 py-0.5 rounded bg-white/8 text-slate-200 tracking-normal font-semibold">
                        {room.settings.isPublic !== false ? 'Public' : 'Privé'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 tracking-normal font-semibold">
                        Manche {heatNumber}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="mt-0.5 flex items-center gap-2 text-2xl sm:text-3xl font-mono font-black tracking-[0.22em] text-white cursor-pointer"
                      title="Copier le code"
                    >
                      {room.code}
                      {copiedCode ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4 text-slate-400" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="shrink-0 h-11 px-3.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-300" />
                        Lien copié !
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4" />
                        Inviter
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 mt-2">
                  Partage le lien ou le code : le salon reste ouvert même si tu bascules sur
                  WhatsApp{transport === 'p2p' ? ' (mode P2P)' : ''}.
                </p>
              </div>

              {/* Ready Check & Waiting Status (Lobby Phase) */}
              {room.phase === 'lobby' && (
                <div
                  className={`rounded-xl border p-3.5 space-y-2.5 ${
                    allReady
                      ? 'bg-emerald-500/18 border-emerald-400/55'
                      : playerCount >= 2
                        ? 'bg-emerald-500/10 border-emerald-400/30'
                        : 'bg-sky-500/10 border-sky-400/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <Bell
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          allReady || playerCount >= 2 ? 'text-emerald-300' : 'text-sky-300'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-white leading-snug">
                          {allReady
                            ? `Tous les pilotes sont prêts (${readyCount}/${connectedPlayers.length}) !`
                            : playerCount === 1
                              ? 'Tu es 1 pilote sur la plage — en attente des autres'
                              : `${playerCount} pilotes sur la plage · ${readyCount}/${connectedPlayers.length} prêts`}
                        </div>
                        {lastEventText && (
                          <div className="text-[11px] text-slate-200 mt-0.5">{lastEventText}</div>
                        )}
                      </div>
                    </div>

                    {room.waitEndsAtMs && waitRemSec > 0 && (
                      <div className="shrink-0 flex items-center gap-1 rounded-lg bg-slate-950/80 border border-white/12 px-2 py-1 font-mono text-xs font-extrabold text-amber-300">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        {formatWaitClock(waitRemSec)}
                      </div>
                    )}
                  </div>

                  {/* 1-Tap Ready Toggle for EVERY player */}
                  <button
                    type="button"
                    onClick={() => onToggleReady(!localPlayer?.ready)}
                    className={`w-full h-10 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                      localPlayer?.ready
                        ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-slate-900 border-white/20 text-white hover:bg-slate-800'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {localPlayer?.ready ? 'Prêt sur la grille ✓ (toucher pour annuler)' : 'Je suis prêt !'}
                  </button>

                  {room.waitEndsAtMs && waitRemSec > 0 ? (
                    <div className="space-y-2">
                      <div className="h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 transition-[width] duration-300"
                          style={{ width: `${waitProgressPct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                        <span>
                          Départ auto dans {formatWaitClock(waitRemSec)} (ou lancement manuel)
                        </span>
                        {isHost && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onExtendWaitTimer(30)}
                              className="h-7 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-[11px] font-bold text-sky-200 flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              30 s
                            </button>
                            <button
                              type="button"
                              onClick={() => onSetWaitTimer(null)}
                              className="h-7 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-[11px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                            >
                              <Pause className="w-3 h-3" />
                              Manuel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                      <span>
                        {isHost
                          ? 'Départ manuel : tu lances quand tout le monde est prêt.'
                          : `Départ manuel : ${hostPlayer?.name ?? "l'organisateur"} lance quand tout le monde est prêt.`}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Connected Pilots with Ready Status & Series Points */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Grille de départ ({playerCount}/12)
                  </span>
                  <span className="text-[11px] text-emerald-300 font-semibold">
                    {room.phase === 'lobby'
                      ? `${readyCount}/${connectedPlayers.length} prêts`
                      : room.phase === 'running'
                        ? `Manche ${heatNumber} en cours`
                        : room.phase === 'countdown'
                          ? 'Décompte en cours'
                          : `Manche ${heatNumber} terminée`}
                  </span>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {room.players.map((p, idx) => {
                    const isMe = p.id === localPlayerId;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                          isMe
                            ? 'bg-sky-500/15 border-sky-400/35'
                            : 'bg-slate-900/80 border-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-7 text-xs font-mono font-bold text-emerald-300 shrink-0">
                            P{p.gridSlot + 1 || idx + 1}
                          </span>
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/50 shrink-0"
                            style={{ backgroundColor: p.hullColor }}
                          />
                          <span className="text-sm font-bold text-white truncate">
                            {p.name}
                            {isMe && (
                              <span className="ml-1.5 text-[11px] font-semibold text-sky-300">
                                (Toi)
                              </span>
                            )}
                          </span>
                          {p.isHost && (
                            <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          {p.connected === false && (
                            <span className="text-[10px] font-semibold text-amber-300 shrink-0">
                              (reconnexion…)
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {p.racesCompleted > 0 && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300">
                              {p.seriesPoints} pt{p.seriesPoints > 1 ? 's' : ''}
                            </span>
                          )}
                          {room.phase === 'lobby' && p.ready ? (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 flex items-center gap-0.5">
                              <Check className="w-3 h-3" />
                              Prêt
                            </span>
                          ) : (
                            <span className="text-xs font-mono text-slate-400">
                              {p.sailSizeId}m² · #{p.sailNumber}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 1-Tap Quick-Chat (WindGP-inspired, zero keyboard needed on mobile!) */}
              <div className="rounded-xl bg-slate-900/75 border border-white/10 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <MessageCircle className="w-3.5 h-3.5 text-sky-400" />
                  Messages rapides
                </div>
                {recentChats.length > 0 && (
                  <div className="space-y-1 text-xs bg-slate-950/70 rounded-lg p-2 border border-white/8">
                    {recentChats.map((c) => (
                      <div key={c.id} className="flex items-baseline gap-1.5 leading-snug">
                        <span
                          className="w-2 h-2 rounded-full shrink-0 self-center"
                          style={{ backgroundColor: c.hullColor }}
                        />
                        <span className="font-bold text-slate-200 shrink-0">{c.senderName} :</span>
                        <span className="text-slate-300 truncate">{c.text}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CHAT_PRESETS.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() => onSendChat(phrase)}
                      className="h-8 px-2.5 rounded-lg bg-white/7 hover:bg-sky-500/20 border border-white/12 hover:border-sky-400/40 text-[11px] font-bold text-slate-100 transition active:scale-95 cursor-pointer"
                    >
                      {phrase}
                    </button>
                  ))}
                </div>
              </div>

              {/* Race Settings (Host editable, Guest read-only) */}
              <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Réglages de la manche
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 shrink-0">
                    <Wind className="w-3.5 h-3.5" />
                    {Math.round(room.settings.windKts)} nds synchronisé
                  </span>
                </div>

                {isHost ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Plage</label>
                      <select
                        value={room.settings.spotId}
                        onChange={(e) => onUpdateSettings({ spotId: e.target.value })}
                        className="w-full h-10 rounded-lg bg-slate-950 border border-white/15 px-2.5 text-xs font-semibold text-white"
                      >
                        {FRENCH_SPOTS.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.name} ({sp.department})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Parcours</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'test_2', label: 'Test 2 bouées' },
                            { id: 'test_3', label: 'Test 3 bouées' },
                            { id: 'banane', label: 'Banane' },
                            { id: 'triangle', label: 'Triangle' },
                            { id: 'isrr_banane', label: 'Banane ISRR' },
                            { id: 'isrr_trapeze', label: 'Trapèze ISRR' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateSettings({ courseMode: opt.id })}
                            className={`h-9 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              room.settings.courseMode === opt.id
                                ? opt.id.startsWith('isrr_')
                                  ? 'bg-orange-500 text-slate-950 border-orange-400'
                                  : 'bg-sky-500 text-slate-950 border-sky-400'
                                : opt.id.startsWith('isrr_')
                                  ? 'bg-orange-950/35 text-orange-200 border-orange-400/25'
                                  : 'bg-slate-950 text-slate-300 border-white/15'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Nombre de tours
                      </label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 5].map((laps) => (
                          <button
                            key={laps}
                            type="button"
                            onClick={() => onUpdateSettings({ laps })}
                            className={`h-9 rounded-lg text-xs font-bold border transition cursor-pointer ${
                              room.settings.laps === laps
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                : 'bg-slate-950 text-slate-300 border-white/15'
                            }`}
                          >
                            {laps}T
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Départ & Visibilité
                      </label>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { sec: 0, label: 'Manuel' },
                            { sec: 30, label: '30 s' },
                            { sec: 60, label: '60 s' },
                            { sec: 90, label: '90 s' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.sec}
                            type="button"
                            onClick={() => onUpdateSettings({ waitDurationSec: opt.sec })}
                            className={`h-9 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                              (room.settings.waitDurationSec ?? 0) === opt.sec
                                ? 'bg-amber-400 text-slate-950 border-amber-300'
                                : 'bg-slate-950 text-slate-300 border-white/15'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="sm:col-span-2 flex items-center justify-between gap-2 pt-1 border-t border-white/8">
                      <span className="text-[11px] text-slate-400">Visibilité du salon</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ isPublic: true })}
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer ${
                            room.settings.isPublic !== false
                              ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                              : 'bg-slate-950 border-white/12 text-slate-400'
                          }`}
                        >
                          <Globe className="w-3 h-3" />
                          Public
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ isPublic: false })}
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer ${
                            room.settings.isPublic === false
                              ? 'bg-amber-400/20 border-amber-400/60 text-amber-200'
                              : 'bg-slate-950 border-white/12 text-slate-400'
                          }`}
                        >
                          <Lock className="w-3 h-3" />
                          Privé
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200">
                    <span>
                      Plage : <strong>{activeSpot?.name ?? room.settings.spotId}</strong>
                    </span>
                    <span>
                      Parcours : <strong>{formatCourseLabel(room.settings.courseMode)}</strong>
                    </span>
                    <span>
                      <strong>
                        {room.settings.laps} {room.settings.laps > 1 ? 'tours' : 'tour'}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Primary Actions (Protected against accidental mid-race restart!) */}
              <div className="space-y-2">
                {isHost ? (
                  isRaceActive ? (
                    <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 p-3 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        Manche {heatNumber} en cours — relancement verrouillé
                      </div>
                      {!confirmInterrupt ? (
                        <button
                          type="button"
                          onClick={() => setConfirmInterrupt(true)}
                          className="w-full h-10 rounded-xl bg-white/8 hover:bg-amber-500/20 border border-amber-400/35 text-xs font-bold text-amber-100 cursor-pointer"
                        >
                          Arrêter ou relancer cette manche…
                        </button>
                      ) : (
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmInterrupt(false);
                              onReturnToLobby();
                            }}
                            className="h-10 rounded-xl bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/45 text-[11px] font-extrabold text-sky-100 cursor-pointer"
                          >
                            Retour grille
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmInterrupt(false);
                              onStartRace(true);
                              onClose();
                            }}
                            className="h-10 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                          >
                            Relancer (5s)
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmInterrupt(false)}
                            className="h-10 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-slate-200 cursor-pointer"
                          >
                            Annuler
                          </button>
                        </div>
                      )}
                    </div>
                  ) : room.phase === 'finished' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onStartRace(false);
                          onClose();
                        }}
                        className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.99] cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current shrink-0" />
                        Lancer la Manche {heatNumber + 1} · {playerCount}{' '}
                        {playerCount > 1 ? 'pilotes' : 'pilote'} (5s)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onReturnToLobby();
                          onClose();
                        }}
                        className="w-full h-10 rounded-xl bg-white/8 hover:bg-white/12 border border-white/15 text-xs font-bold text-slate-100 cursor-pointer"
                      >
                        Retour sur la grille pour préparer la Manche {heatNumber + 1}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onStartRace(false);
                        onClose();
                      }}
                      className={`w-full h-12 rounded-xl text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.99] cursor-pointer ${
                        allReady
                          ? 'bg-emerald-400 hover:bg-emerald-300 ring-2 ring-emerald-300/60'
                          : 'bg-emerald-500 hover:bg-emerald-400'
                      }`}
                    >
                      <Play className="w-4 h-4 fill-current shrink-0" />
                      {allReady
                        ? `Tout le monde est prêt · Lancer M${heatNumber} (5s)`
                        : `Lancer le départ · M${heatNumber} (${playerCount} ${playerCount > 1 ? 'pilotes' : 'pilote'})`}
                    </button>
                  )
                ) : (
                  <div className="rounded-xl bg-sky-500/10 border border-sky-400/25 px-3.5 py-2.5 text-xs text-sky-200 text-center">
                    {isRaceActive
                      ? `Manche ${heatNumber} en cours — ferme cette fenêtre pour reprendre la barre !`
                      : room.waitEndsAtMs && waitRemSec > 0
                        ? `Départ dans ${formatWaitClock(waitRemSec)} (ou plus tôt si ${
                            hostPlayer?.name ?? "l'organisateur"
                          } lance). Clique « Je suis prêt » et échauffe-toi sur la plage !`
                        : `Clique « Je suis prêt » : ${
                            hostPlayer?.name ?? "l'organisateur"
                          } lance le départ dès que tout le monde est paré.`}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white cursor-pointer"
                  >
                    Retour sur la plage
                  </button>
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="h-10 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-bold text-rose-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Quitter le salon
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
