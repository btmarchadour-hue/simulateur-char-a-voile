import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Copy,
  Crown,
  Flag,
  LogOut,
  Pause,
  Play,
  Plus,
  Share2,
  Users,
  Wind,
  X,
} from 'lucide-react';
import { FRENCH_SPOTS, SPOT_BY_ID } from '../sim/catalog';
import {
  type MultiplayerRoomSettings,
  type MultiplayerTransportKind,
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
  syncedNowMs: () => number;
  onChangePilotName: (name: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onUpdateSettings: (partial: Partial<MultiplayerRoomSettings>) => void;
  onSetWaitTimer: (waitSec: number | null) => void;
  onExtendWaitTimer: (extraSec?: number) => void;
  onStartRace: () => void;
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

export const RaceLobbyModal: React.FC<RaceLobbyModalProps> = ({
  pilotName,
  initialJoinCode,
  room,
  localPlayerId,
  connecting,
  transport,
  error,
  syncedNowMs,
  onChangePilotName,
  onCreateRoom,
  onJoinRoom,
  onUpdateSettings,
  onSetWaitTimer,
  onExtendWaitTimer,
  onStartRace,
  onReturnToLobby,
  onLeaveRoom,
  onClose,
}) => {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [waitRemSec, setWaitRemSec] = useState<number>(0);

  useEffect(() => {
    if (initialJoinCode) setJoinCode(initialJoinCode);
  }, [initialJoinCode]);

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
  const activeSpot = room ? SPOT_BY_ID[room.settings.spotId as keyof typeof SPOT_BY_ID] : null;
  const playerCount = room?.players.length ?? 0;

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
      // User cancelled native share or unsupported; fall back to clipboard copy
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
      return 'Temps écoulé · en attente d’autres pilotes ou lancement manuel';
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
                  ? `Salon ${room.code} · ${playerCount} ${playerCount > 1 ? 'pilotes' : 'pilote'}`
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

          {/* Pilot Nickname & Create / Join (when not in a room) */}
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

              {/* Create a new race room */}
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 p-3.5 space-y-2.5">
                <div>
                  <div className="text-sm font-bold text-white">Créer une nouvelle course</div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Tu arrives directement sur la plage en place #1 de la grille de départ, avec un
                    code à 4 lettres à partager et un départ auto ou manuel.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={connecting}
                  onClick={onCreateRoom}
                  className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  {connecting ? 'Création du salon...' : 'Créer un salon de course'}
                </button>
              </div>

              {/* Join existing race room — min-w-0 on input prevents mobile right-edge clipping */}
              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3.5 space-y-2.5">
                <div className="text-sm font-bold text-white">Rejoindre une course existante</div>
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
              {/* Room Code & 1-Tap Invite Share */}
              <div className="rounded-xl bg-slate-900 border border-sky-400/30 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-sky-300">
                      Code du salon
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

              {/* Live Player-Count Alert + Waiting Period Countdown */}
              {room.phase === 'lobby' && (
                <div
                  className={`rounded-xl border p-3.5 space-y-2.5 ${
                    playerCount >= 2
                      ? 'bg-emerald-500/12 border-emerald-400/35'
                      : 'bg-sky-500/10 border-sky-400/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <Bell
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          playerCount >= 2 ? 'text-emerald-300' : 'text-sky-300'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-white leading-snug">
                          {playerCount === 1
                            ? 'Tu es 1 pilote dans le salon — en attente des autres'
                            : `Vous êtes ${playerCount} pilotes dans le salon !`}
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
                          {playerCount >= 2
                            ? `Départ auto dans ${formatWaitClock(waitRemSec)} (ou lancement manuel par l’organisateur)`
                            : `Attente d’autres pilotes (${formatWaitClock(waitRemSec)})`}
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
                          ? 'Mode manuel actif : lance le départ dès que tout le monde est prêt.'
                          : `Départ manuel : ${hostPlayer?.name ?? "l'organisateur"} lance dès que tout le monde est là.`}
                      </span>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onSetWaitTimer(60)}
                          className="h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-[11px] font-bold text-sky-200 flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Clock className="w-3 h-3" />
                          Attendre 60 s
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Connected Pilots */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Grille de départ ({playerCount}/12)
                  </span>
                  <span className="text-[11px] text-emerald-300 font-semibold">
                    {playerCount >= 2 ? 'Prêt pour le départ' : 'En attente sur la plage'}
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
                        <span className="text-xs font-mono text-slate-300 shrink-0">
                          {p.sailSizeId}m² · #{p.sailNumber}
                        </span>
                      </div>
                    );
                  })}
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
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateSettings({ courseMode: opt.id })}
                            className={`h-9 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              room.settings.courseMode === opt.id
                                ? 'bg-sky-500 text-slate-950 border-sky-400'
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
                        Temps d’attente joueurs
                      </label>
                      <div className="grid grid-cols-4 gap-1.5">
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
                            className={`h-9 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              (room.settings.waitDurationSec ?? 60) === opt.sec
                                ? 'bg-amber-400 text-slate-950 border-amber-300'
                                : 'bg-slate-950 text-slate-300 border-white/15'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200">
                    <span>
                      Plage : <strong>{activeSpot?.name ?? room.settings.spotId}</strong>
                    </span>
                    <span>
                      Parcours :{' '}
                      <strong>
                        {room.settings.courseMode === 'test_2'
                          ? 'Test 2 bouées'
                          : room.settings.courseMode === 'test_3'
                            ? 'Test 3 bouées'
                            : room.settings.courseMode === 'triangle'
                              ? 'Triangle'
                              : 'Banane'}
                      </strong>
                    </span>
                    <span>
                      <strong>
                        {room.settings.laps} {room.settings.laps > 1 ? 'tours' : 'tour'}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Primary Actions */}
              <div className="space-y-2">
                {isHost ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onStartRace();
                        onClose();
                      }}
                      className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.99] cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current shrink-0" />
                      {room.phase === 'running' || room.phase === 'countdown'
                        ? `Relancer maintenant · ${playerCount} ${playerCount > 1 ? 'pilotes' : 'pilote'} (5s)`
                        : `Lancer maintenant · ${playerCount} ${playerCount > 1 ? 'pilotes' : 'pilote'} (5s)`}
                    </button>
                    {room.phase !== 'lobby' && (
                      <button
                        type="button"
                        onClick={onReturnToLobby}
                        className="w-full h-10 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        Arrêter la manche en cours
                      </button>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl bg-sky-500/10 border border-sky-400/25 px-3.5 py-2.5 text-xs text-sky-200 text-center">
                    {room.waitEndsAtMs && waitRemSec > 0
                      ? `Départ dans ${formatWaitClock(waitRemSec)} (ou plus tôt si ${
                          hostPlayer?.name ?? "l'organisateur"
                        } lance). Tu peux fermer cette fenêtre et t’échauffer !`
                      : `En attente du départ lancé par ${
                          hostPlayer?.name ?? "l'organisateur"
                        }. Tu peux fermer cette fenêtre et t’échauffer sur la plage !`}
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
