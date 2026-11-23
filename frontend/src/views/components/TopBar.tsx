import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

export function TopBar({ title, back = '/', right, onBack }: { title?: ReactNode; back?: string | false; right?: ReactNode; onBack?: () => void }) {
  const navigate = useNavigate();
  return (
    <header className="flex items-center gap-3 py-3">
      {back !== false && (
        <button
          type="button"
          className="btn btn-paper h-12 min-h-0 w-12 px-0 text-xl"
          onClick={() => {
            onBack?.();
            navigate(back);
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
