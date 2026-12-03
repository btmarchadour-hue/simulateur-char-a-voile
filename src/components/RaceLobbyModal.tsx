import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Flag,
  LogOut,
  Play,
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
  onChangePilotName: (name: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onUpdateSettings: (partial: Partial<MultiplayerRoomSettings>) => void;
  onStartRace: () => void;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export const RaceLobbyModal: React.FC<RaceLobbyModalProps> = ({
  pilotName,
  initialJoinCode,
  room,
  localPlayerId,
  connecting,
  transport,
  error,
  onChangePilotName,
  onCreateRoom,
  onJoinRoom,
  onUpdateSettings,
  onStartRace,
  onReturnToLobby,
  onLeaveRoom,
  onClose,
}) => {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (initialJoinCode) setJoinCode(initialJoinCode);
  }, [initialJoinCode]);

  const isHost = Boolean(room && localPlayerId && room.hostId === localPlayerId);
  const hostPlayer = room?.players.find((p) => p.id === room.hostId);
  const activeSpot = room ? SPOT_BY_ID[room.settings.spotId as keyof typeof SPOT_BY_ID] : null;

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-4">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0b121e] border border-white/15 shadow-2xl text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center text-emerald-300">
              <Flag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-white">
                Mode Course Multijoueur
              </h2>
              <p className="text-[11px] text-slate-400">
                {room
                  ? `Salon ${room.code} · ${room.players.length} ${
                      room.players.length > 1 ? 'pilotes' : 'pilote'
                    }`
                  : 'Roulez ensemble sur la même plage, PC ou smartphone'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300"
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

          {/* Pilot Nickname (always editable before starting) */}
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
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-white">Créer une nouvelle course</div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Génère un code à 4 lettres à partager au club ou sur WhatsApp.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={connecting}
                  onClick={onCreateRoom}
                  className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition active:scale-[0.99]"
                >
                  <Users className="w-4 h-4" />
                  {connecting ? 'Création du salon...' : 'Créer un salon de course'}
                </button>
              </div>

              {/* Join existing race room */}
              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3.5 space-y-2.5">
                <div className="text-sm font-bold text-white">Rejoindre une course existante</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(sanitizeRoomCode(e.target.value))}
                    placeholder="CODE (ex. CVBM)"
                    className="flex-1 h-12 rounded-xl bg-slate-950 border border-white/15 px-3.5 text-center font-mono text-lg font-extrabold tracking-[0.22em] text-sky-300 uppercase placeholder:tracking-normal placeholder:text-xs placeholder:font-sans placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    disabled={connecting || joinCode.length < 3}
                    onClick={() => onJoinRoom(joinCode)}
                    className="h-12 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-extrabold text-sm transition active:scale-[0.98]"
                  >
                    {connecting ? '...' : 'Rejoindre'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Active Room View */}
          {room && (
            <div className="space-y-4">
              {/* Room Code & 1-Tap Invite Share */}
              <div className="rounded-xl bg-slate-900 border border-sky-400/30 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-sky-300">
                      Code du salon
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="mt-0.5 flex items-center gap-2 text-2xl sm:text-3xl font-mono font-black tracking-[0.22em] text-white"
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
                    className="h-11 px-3.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1.5 transition"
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
                  Envoie le lien ou le code à tes amis : ils rejoignent directement la même plage avec le même vent
                  {transport === 'p2p' ? ' (connexion directe P2P)' : ''}.
                </p>
              </div>

              {/* Connected Pilots */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Chars inscrits ({room.players.length}/12)
                  </span>
                  <span className="text-[11px] text-emerald-300 font-semibold">
                    Grille prête
                  </span>
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {room.players.map((p, idx) => {
                    const isMe = p.id === localPlayerId;
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl border ${
                          isMe
                            ? 'bg-sky-500/15 border-sky-400/35'
                            : 'bg-slate-900/80 border-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 text-xs font-mono font-bold text-slate-400">
                            #{idx + 1}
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
                        </div>
                        <span className="text-xs font-mono text-slate-300 shrink-0">
                          Voile {p.sailSizeId}m² · #{p.sailNumber}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Race Settings (Host editable, Guest read-only) */}
              <div className="rounded-xl bg-slate-900/80 border border-white/10 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Réglages de la manche
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300">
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
                            className={`h-9 rounded-lg text-[11px] font-bold border transition ${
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
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Nombre de tours
                      </label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 5].map((laps) => (
                          <button
                            key={laps}
                            type="button"
                            onClick={() => onUpdateSettings({ laps })}
                            className={`h-9 rounded-lg text-xs font-bold border transition ${
                              room.settings.laps === laps
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                : 'bg-slate-950 text-slate-300 border-white/15'
                            }`}
                          >
                            {laps} {laps > 1 ? 'tours' : 'tour'}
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
                      className="w-full h-12 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.99]"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      {room.phase === 'running' || room.phase === 'countdown'
                        ? 'Relancer un départ groupé (5s)'
                        : 'Lancer le départ groupé (5s)'}
                    </button>
                    {room.phase !== 'lobby' && (
                      <button
                        type="button"
                        onClick={onReturnToLobby}
                        className="w-full h-10 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200"
                      >
                        Arrêter la manche en cours
                      </button>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl bg-sky-500/10 border border-sky-400/25 px-3.5 py-2.5 text-xs text-sky-200 text-center">
                    En attente du départ lancé par{' '}
                    <strong className="text-white">{hostPlayer?.name ?? "l'organisateur"}</strong>.
                    Tu peux déjà fermer cette fenêtre et t’échauffer sur la plage !
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white"
                  >
                    Rouler sur la plage
                  </button>
                  <button
                    type="button"
                    onClick={onLeaveRoom}
                    className="h-10 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-bold text-rose-200 flex items-center justify-center gap-1.5"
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
