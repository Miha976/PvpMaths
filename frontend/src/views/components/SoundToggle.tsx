import { useSound } from '../../viewmodels/useSound';

/** Bouton du bandeau pour couper ou remettre les sons du jeu (`className` : pour le glisser dans un groupe de boutons). */
export function SoundToggle({ className = 'btn btn-paper h-12 min-h-0 w-12 shrink-0 px-0 text-xl' }: { className?: string }) {
  const { muted, toggle } = useSound();
  return (
    <button
      type="button"
      className={className}
      onClick={toggle}
      aria-pressed={!muted}
      aria-label={muted ? 'Remettre les sons' : 'Couper les sons'}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  );
}
