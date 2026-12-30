import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { User } from 'firebase/auth';
import {
  completePendingGoogleRedirect,
  flushPendingClubScores,
  queuePendingClubScore,
  signInClubWithGoogle,
  signOutClub,
  submitClubScore,
  subscribeClubAuth,
  type SubmitClubScoreInput,
} from '../sim/leaderboard';
import { sanitizePilotName } from '../sim/multiplayerTypes';

export interface UseClubAuthResult {
  clubUser: User | null;
  clubUserRef: MutableRefObject<User | null>;
  clubAuthBusy: boolean;
  clubAuthError: string | null;
  clubPublishStatus: string | null;
  setClubPublishStatus: (status: string | null) => void;
  publishScoreToClub: (input: SubmitClubScoreInput) => Promise<void>;
  handleSignInGoogle: (publishPending?: boolean) => Promise<void>;
  handleSignOutGoogle: () => Promise<void>;
}

/**
 * Manages Firebase Google authentication for the CVBM club leaderboard & instructor portal,
 * plus automatic background publication of queued race scores upon sign-in.
 */
export function useClubAuth(params: {
  pilotNameRef: MutableRefObject<string>;
  onAutoResolvePilotName: (name: string) => void;
}): UseClubAuthResult {
  const { pilotNameRef, onAutoResolvePilotName } = params;
  const [clubUser, setClubUser] = useState<User | null>(null);
  const clubUserRef = useRef<User | null>(null);
  const [clubAuthBusy, setClubAuthBusy] = useState<boolean>(false);
  const [clubAuthError, setClubAuthError] = useState<string | null>(null);
  const [clubPublishStatus, setClubPublishStatus] = useState<string | null>(null);
  const pendingClubSubmitRef = useRef<SubmitClubScoreInput | null>(null);

  useEffect(() => {
    void completePendingGoogleRedirect();
    const unsub = subscribeClubAuth((user) => {
      clubUserRef.current = user;
      setClubUser(user);
      let resolvedName = pilotNameRef.current;
      if (user?.displayName && resolvedName === 'Pilote CVBM') {
        const clean = sanitizePilotName(user.displayName.split(' ')[0] || user.displayName);
        resolvedName = clean;
        onAutoResolvePilotName(clean);
      }
      if (user && user.emailVerified) {
        void flushPendingClubScores(resolvedName)
          .then((res) => {
            if (res.publishedCount > 0) {
              const rankPart =
                res.lastRank !== null && res.lastTotal > 0
                  ? ` · #${res.lastRank}/${res.lastTotal} au club !`
                  : ' !';
              setClubPublishStatus(`Publié automatiquement${rankPart}`);
            }
          })
          .catch(() => {
            // Non-blocking background flush; scores remain queued for retry
          });
      }
    });
    return unsub;
  }, [onAutoResolvePilotName, pilotNameRef]);

  const publishScoreToClub = useCallback(async (input: SubmitClubScoreInput) => {
    pendingClubSubmitRef.current = input;
    const user = clubUserRef.current;
    if (!user || !user.emailVerified) {
      queuePendingClubScore(input);
      setClubPublishStatus(null);
      return;
    }
    try {
      setClubPublishStatus('Publication automatique…');
      const res = await submitClubScore(input);
      if (res.saved) {
        pendingClubSubmitRef.current = null;
        const rankSuffix =
          res.rank !== null && res.total > 0 ? ` · #${res.rank}/${res.total} au club !` : ' !';
        setClubPublishStatus(
          res.improved
            ? `Publié automatiquement${rankSuffix}`
            : `Ton record club reste meilleur${rankSuffix}`,
        );
      }
    } catch {
      setClubPublishStatus('Erreur réseau — réessaie depuis le classement.');
    }
  }, []);

  const handleSignInGoogle = useCallback(
    async (publishPending = false) => {
      setClubAuthBusy(true);
      setClubAuthError(null);
      try {
        let user: User | null = null;
        try {
          user = await signInClubWithGoogle();
        } catch (err) {
          const code =
            typeof err === 'object' && err !== null && 'code' in err
              ? String((err as { code?: unknown }).code ?? '')
              : '';
          const msg = err instanceof Error ? err.message : '';
          const combined = `${code} ${msg}`;

          if (combined.includes('unauthorized-domain')) {
            const host = window.location.hostname || 'ce domaine';
            setClubAuthError(
              `Domaine « ${host} » non autorisé par Firebase : ajoute-le dans Firebase Console → Authentication → Paramètres → Domaines autorisés.`,
            );
          } else if (combined.includes('popup-blocked')) {
            setClubAuthError(
              'Pop-up bloquée : autorise les pop-ups ou ouvre l’appli directement dans Safari/Chrome.',
            );
          } else if (combined.includes('operation-not-supported-in-this-environment')) {
            setClubAuthError(
              'Ouvre le lien dans Safari ou Chrome (hors navigateur intégré WhatsApp/Messenger) pour te connecter avec Google.',
            );
          } else if (combined.includes('network-request-failed')) {
            setClubAuthError('Erreur réseau : vérifie ta connexion internet et réessaie.');
          } else if (
            !combined.includes('popup-closed-by-user') &&
            !combined.includes('cancelled-popup-request')
          ) {
            setClubAuthError(
              `Connexion Google impossible (${code || 'bloquée par le navigateur'}).`,
            );
          }
          return;
        }

        if (!user) return;

        clubUserRef.current = user;
        setClubUser(user);
        const resolvedName =
          pilotNameRef.current !== 'Pilote CVBM'
            ? pilotNameRef.current
            : sanitizePilotName(user.displayName?.split(' ')[0] || 'Pilote CVBM');
        if (pilotNameRef.current === 'Pilote CVBM') {
          onAutoResolvePilotName(resolvedName);
        }

        try {
          const flushed = await flushPendingClubScores(resolvedName);
          if (flushed.publishedCount > 0) {
            pendingClubSubmitRef.current = null;
            const rankSuffix =
              flushed.lastRank !== null && flushed.lastTotal > 0
                ? ` · #${flushed.lastRank}/${flushed.lastTotal} au club !`
                : ' !';
            setClubPublishStatus(`Publié automatiquement${rankSuffix}`);
          } else if (publishPending && pendingClubSubmitRef.current) {
            const pending = pendingClubSubmitRef.current;
            await publishScoreToClub({
              ...pending,
              pilotName: resolvedName,
            });
          }
        } catch {
          setClubPublishStatus('Connecté ! Erreur d’envoi — réessaie au prochain tour.');
        }
      } finally {
        setClubAuthBusy(false);
      }
    },
    [onAutoResolvePilotName, pilotNameRef, publishScoreToClub],
  );

  const handleSignOutGoogle = useCallback(async () => {
    setClubAuthBusy(true);
    try {
      await signOutClub();
      clubUserRef.current = null;
      setClubUser(null);
      setClubPublishStatus(null);
    } finally {
      setClubAuthBusy(false);
    }
  }, []);

  return {
    clubUser,
    clubUserRef,
    clubAuthBusy,
    clubAuthError,
    clubPublishStatus,
    setClubPublishStatus,
    publishScoreToClub,
    handleSignInGoogle,
    handleSignOutGoogle,
  };
}
