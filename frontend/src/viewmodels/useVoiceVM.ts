import { useEffect, useState } from 'react';
import { canSpeak, listVoices, speech, voiceSettings, type Pace, type Voice, type VoiceSettings } from '../services/speech';

export const SAMPLE = 'Bonjour ! C’est moi qui te lirai les énoncés. Léa a 24 billes et en donne 3/4 à son frère. Combien en donne-t-elle ?';

/** Choisir la voix qui lit les énoncés (et sa vitesse) : on écoute chaque voix avant de la garder. */
export function useVoiceVM() {
  const [voices, setVoices] = useState<Voice[] | null>(null);
  const [settings, setSettings] = useState<VoiceSettings>(voiceSettings.get());
  /** Voix en train d'être écoutée ('auto' pour la voix automatique). */
  const [playing, setPlaying] = useState<string | null>(null);

  useEffect(() => {
    void listVoices().then(setVoices);
    return () => speech.stop();
  }, []);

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

  return { available: canSpeak(), voices, settings, playing, listen, choose, setPace, best: voices?.[0] ?? null };
}
