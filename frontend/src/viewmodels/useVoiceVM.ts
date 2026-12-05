import { useEffect, useRef, useState } from 'react';
import { canSpeak, listVoices, refreshVoices, speech, voiceSettings, type Pace, type Voice, type VoiceSettings } from '../services/speech';
import { downloadVoice, PIPER_VOICES, piperSupported, removeVoice } from '../services/piper/piperClient';

/** Où en est le téléchargement d'une voix Piper. */
export type Download = { progress: number } | { error: string };

export const SAMPLE = 'Bonjour ! C’est moi qui te lirai les énoncés. Léa a 24 billes et en donne 3/4 à son frère. Combien en donne-t-elle ?';

/** Choisir la voix qui lit les énoncés (et sa vitesse) : on écoute chaque voix avant de la garder. */
export function useVoiceVM() {
  const [voices, setVoices] = useState<Voice[] | null>(null);
  const [settings, setSettings] = useState<VoiceSettings>(voiceSettings.get());
  /** Voix en train d'être écoutée ('auto' pour la voix automatique). */
  const [playing, setPlaying] = useState<string | null>(null);

  const [downloads, setDownloads] = useState<Record<string, Download>>({});
  const aborts = useRef(new Map<string, AbortController>());

  useEffect(() => {
    void listVoices().then(setVoices);
    const pending = aborts.current;
    return () => {
      speech.stop();
      pending.forEach((a) => a.abort());
    };
  }, []);

  const setDownload = (key: string, d: Download | null) =>
    setDownloads((all) => {
      const next = { ...all };
      if (d) next[key] = d;
      else delete next[key];
      return next;
    });

  /** Télécharge une voix naturelle ; une fois là, elle est choisie et on l'écoute. */
  const download = async (key: string) => {
    const abort = new AbortController();
    aborts.current.set(key, abort);
    setDownload(key, { progress: 0 });
    try {
      await downloadVoice(key, (progress) => setDownload(key, { progress }), abort.signal);
      setDownload(key, null);
      setVoices(await refreshVoices());
      choose(`piper:${key}`);
    } catch {
      setDownload(key, abort.signal.aborted ? null : { error: navigator.onLine ? 'Le téléchargement a échoué. Réessaie plus tard.' : 'Pas de connexion Internet.' });
    } finally {
      aborts.current.delete(key);
    }
  };

  const cancel = (key: string) => aborts.current.get(key)?.abort();

  const remove = async (key: string) => {
    speech.stop();
    setPlaying(null);
    await removeVoice(key);
    if (settings.voice === `piper:${key}`) update({ voice: null });
    setVoices(await refreshVoices());
  };

  const update = (next: Partial<VoiceSettings>) => {
    voiceSettings.set(next);
    setSettings(voiceSettings.get());
  };

  /** Écoute une voix (un second appui l'arrête). */
  const listen = (id: string | null, pace: Pace = settings.pace) => {
    const key = id ?? 'auto';
    if (playing === key) {
      speech.stop();
      setPlaying(null);
      return;
    }
    setPlaying(key);
    speech.speak(SAMPLE, () => setPlaying((p) => (p === key ? null : p)), { voice: id, pace });
  };

  /** Garder cette voix, et la faire entendre. */
  const choose = (id: string | null) => {
    update({ voice: id });
    setPlaying(null);
    listen(id);
  };

  const setPace = (pace: Pace) => {
    update({ pace });
    setPlaying(null);
    listen(settings.voice, pace);
  };

  const stored = new Set((voices ?? []).filter((v) => v.id.startsWith('piper:')).map((v) => v.id.slice(6)));
  const natural = piperSupported()
    ? PIPER_VOICES.map((v) => ({ ...v, stored: stored.has(v.key), download: downloads[v.key] ?? null }))
    : [];

  return {
    available: canSpeak(), voices, settings, playing, listen, choose, setPace, best: voices?.[0] ?? null,
    natural, download, cancel, remove,
  };
}
