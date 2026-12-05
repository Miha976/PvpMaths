import { useEffect, useState } from 'react';
import { canSpeak, speech, warmUp } from '../../services/speech';

/** Bouton 🔈 : lit l'énoncé à voix haute (un second appui arrête la lecture). */
export function ReadAloud({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);
  // une voix Piper charge son modèle à l'avance : la lecture démarre dès l'appui
  useEffect(() => warmUp(), []);
  // la lecture s'arrête quand la question change ou quand on quitte l'écran
  useEffect(() => () => {
    speech.stop();
    setSpeaking(false);
  }, [text]);
  if (!canSpeak()) return null;
  const toggle = () => {
    if (speaking) {
      speech.stop();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    speech.speak(text, () => setSpeaking(false));
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className={`btn btn-paper ml-2 inline-flex h-10 min-h-0 w-10 items-center justify-center rounded-full p-0 align-middle text-lg ${speaking ? 'bg-marker-soft' : ''}`}
      aria-label={speaking ? 'Arrêter la lecture' : 'Lire l’énoncé à voix haute'}
      aria-pressed={speaking}
      title={speaking ? 'Arrêter la lecture' : 'Lire l’énoncé'}
    >
      <span aria-hidden>{speaking ? '⏹' : '🔈'}</span>
    </button>
  );
}
