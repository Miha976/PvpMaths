import { Link } from 'react-router-dom';

/** Grande carte-lien vers une activité : icône, titre, une phrase. */
export function ModeCard({ to, icon, title, text, tone = 'bg-paper', badge }: {
  to: string;
  icon: string;
  title: string;
  text: string;
  /** Classes de couleur de fond (et de texte). */
  tone?: string;
  badge?: string;
}) {
  return (
    <Link to={to} className={`sheet flex items-center gap-3 p-4 text-left sm:gap-4 transition-transform active:translate-y-1 sm:p-5 ${tone}`}>
      <span className="text-3xl sm:text-5xl" aria-hidden>{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-display text-lg font-extrabold leading-tight sm:text-2xl">{title}</span>
        <span className="text-sm leading-snug opacity-90 sm:text-base">{text}</span>
      </span>
      {badge && <span className="tag shrink-0 border-2 border-ink bg-redpen text-base text-white">{badge}</span>}
      <span className="shrink-0 text-2xl opacity-60" aria-hidden>›</span>
    </Link>
  );
}
