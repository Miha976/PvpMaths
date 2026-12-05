import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * En-tête d'écran. `back` : la page où revenir. Avec `fromHistory`, on revient plutôt à la page
 * d'où l'on vient (une même page peut s'ouvrir depuis plusieurs onglets), `back` servant si l'on
 * est arrivé directement par un lien.
 */
export function TopBar({ title, back = '/', right, onBack, fromHistory = false }: {
  title?: ReactNode;
  back?: string | false;
  right?: ReactNode;
  onBack?: () => void;
  fromHistory?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <header className="flex items-center gap-3 py-3">
      {back !== false && (
        <button
          type="button"
          className="btn btn-paper h-12 min-h-0 w-12 px-0 text-xl"
          onClick={() => {
            onBack?.();
            const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
            if (fromHistory && idx > 0) navigate(-1);
            else navigate(back);
          }}
          aria-label="Retour"
        >
          ←
        </button>
      )}
      <div className="min-w-0 flex-1 truncate font-display text-xl font-bold">{title}</div>
      {right}
    </header>
  );
}
