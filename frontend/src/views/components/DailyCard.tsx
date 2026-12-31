import { useNavigate } from 'react-router-dom';
import { AVENTURE, MATHS } from '../../features';
import type { DailyStatus } from '../../models/types';
import { useDailyVM } from '../../viewmodels/useDailyVM';

const DAY_LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

/** Les 7 derniers jours : une bouée pleine les jours où le défi a été relevé. */
export function WeekStrip({ week }: { week: DailyStatus['week'] }) {
  return (
    <ol className="flex w-full justify-between gap-1.5" aria-label={`Défis relevés : ${week.filter((d) => d.done).length} sur les 7 derniers jours`}>
      {week.map((d, i) => {
        const date = new Date(`${d.day}T12:00:00`);
        const today = i === week.length - 1;
        return (
          <li key={d.day} className="flex flex-col items-center gap-0.5">
            <span className={`daily-dot ${d.done ? 'is-done' : ''} ${today ? 'is-today' : ''}`} aria-hidden>
              {d.done ? '✓' : ''}
            </span>
            <span className={`text-xs ${today ? 'font-extrabold' : 'text-ink-soft'}`} aria-hidden>{DAY_LETTERS[date.getDay()]}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Carte « Défi du jour » de l'accueil : 5 questions, une fois par jour.
 * Elle montre la série en cours et la semaine ; une fois le défi fait, elle donne rendez-vous demain.
 */
export function DailyCard({ compact = false }: { compact?: boolean }) {
  const status = useDailyVM();
  const navigate = useNavigate();
  if (!status) return null;
  const { done, streak } = status;
  const flame = streak > 0 ? `🔥 ${streak} jour${streak > 1 ? 's' : ''} de suite` : 'Commence une série !';
  return (
    <section className={`sheet daily-card flex flex-col gap-3 ${compact ? 'p-4' : ''}`} aria-labelledby="daily-title">
      <div className="flex items-start gap-3">
        {AVENTURE && <span className="text-4xl" aria-hidden>🍾</span>}
        <div className="min-w-0 flex-1">
          <h2 id="daily-title" className="font-display text-xl font-extrabold leading-tight sm:text-2xl">Défi du jour</h2>
          <p className="text-sm font-bold">{flame}</p>
          <p className="text-sm leading-snug sm:text-base">
            {done
              ? `Relevé : ${status.score} / ${status.total}. Reviens demain pour la suite\u00a0!`
              : `5 questions sur Mayotte${MATHS ? ' et en maths' : ''}.${AVENTURE ? ' Une bouteille à la mer t’attend\u00a0!' : ''}`}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <WeekStrip week={status.week} />
        {!done && (
          <button type="button" className="btn btn-primary w-full" onClick={() => navigate('/practice/daily')}>
            Relever le défi
          </button>
        )}
      </div>
    </section>
  );
}
