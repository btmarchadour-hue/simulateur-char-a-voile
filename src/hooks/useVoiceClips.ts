import { useCallback, useEffect, useState } from 'react';
import type { MutableRefObject } from 'react';
import {
  deleteVoiceClip,
  listVoiceClips,
  saveVoiceClip,
  type VoiceClipKey,
  type VoiceClipRecord,
} from '../sim/voiceClips';

export interface VoiceClipSink {
  setCustomClips: (clips: Record<string, string>) => void;
}

export interface UseVoiceClipsResult {
  voiceClips: Record<string, VoiceClipRecord>;
  handleSaveVoiceClip: (params: {
    clipKey: VoiceClipKey;
    audioDataUrl: string;
    durationSec: number;
    recordedByName: string;
  }) => Promise<void>;
  handleDeleteVoiceClip: (clipKey: VoiceClipKey) => Promise<void>;
}

/**
 * Loads instructor-recorded voice clips (backed by client TTL cache) and keeps
 * the active voice narrator synchronized with custom recordings.
 */
export function useVoiceClips(
  noviceVoiceRef: MutableRefObject<VoiceClipSink | null>,
): UseVoiceClipsResult {
  const [voiceClips, setVoiceClips] = useState<Record<string, VoiceClipRecord>>({});

  useEffect(() => {
    let active = true;
    void listVoiceClips()
      .then((clips) => {
        if (!active) return;
        setVoiceClips(clips);
      })
      .catch(() => {
        // Silent fallback to built-in French voice synthesis
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const map: Record<string, string> = {};
    for (const [key, rec] of Object.entries(voiceClips)) {
      map[key] = rec.audioDataUrl;
    }
    noviceVoiceRef.current?.setCustomClips(map);
  }, [noviceVoiceRef, voiceClips]);

  const handleSaveVoiceClip = useCallback(
    async (params: {
      clipKey: VoiceClipKey;
      audioDataUrl: string;
      durationSec: number;
      recordedByName: string;
    }) => {
      const saved = await saveVoiceClip(params);
      setVoiceClips((prev) => ({
        ...prev,
        [saved.clipKey]: saved,
      }));
    },
    [],
  );

  const handleDeleteVoiceClip = useCallback(async (clipKey: VoiceClipKey) => {
    await deleteVoiceClip(clipKey);
    setVoiceClips((prev) => {
      const next = { ...prev };
      delete next[clipKey];
      return next;
    });
  }, []);

  return {
    voiceClips,
    handleSaveVoiceClip,
    handleDeleteVoiceClip,
  };
}
