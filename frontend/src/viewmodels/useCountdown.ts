import { useEffect, useState } from 'react';

/** Temps restant (ms) jusqu'à `endAt` (timestamp local), rafraîchi ~10 fois/s. */
export function useCountdown(endAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endAt === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [endAt]);
  return endAt === null ? 0 : Math.max(0, endAt - now);
}
