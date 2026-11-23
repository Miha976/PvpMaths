export function TimeBar({ remaining, total }: { remaining: number; total: number }) {
  const pct = total > 0 ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0;
  return (
    <div
      className={`timebar ${pct < 25 ? 'is-low' : ''}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={Math.round(total / 1000)}
      aria-valuenow={Math.ceil(remaining / 1000)}
      aria-label="Temps restant"
    >
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}
