import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { puzzleService } from '../services/puzzleService';
import { useApp } from './AppViewModel';

export type PuzzleResult = { seconds: number; checks: number };

/** « 2 min 05 s » */
export function duration(s: number): string {
  const m = Math.floor(s / 60);
  return m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
}

export function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

type Saved<S> = { state: S; elapsed: number; checks: number };

// la partie en cours est gardée sur l'appareil (on peut fermer l'appli et revenir) ; le stockage peut manquer
const saveKey = (day: string, kind: string) => `anliquiz.casse-tete.${day}.${kind}`;
function load<S>(day: string, kind: string): Saved<S> | null {
  try {
    const raw = localStorage.getItem(saveKey(day, kind));
    return raw ? (JSON.parse(raw) as Saved<S>) : null;
  } catch {
    return null;
  }
}
function store<S>(day: string, kind: string, value: Saved<S> | null) {
  try {
    if (value) localStorage.setItem(saveKey(day, kind), JSON.stringify(value));
    else localStorage.removeItem(saveKey(day, kind));
  } catch {
    /* pas de stockage : tant pis, la partie ne sera pas reprise */
  }
}

/**
 * Ce que tous les casse-têtes du jour ont en commun : l'état de la partie (gardé sur l'appareil), le temps qui
 * défile sans limite, les vérifications ratées, la réussite et le partage. `S` : ce que le joueur a rempli.
 */
export function usePuzzleRun<S>({ day, kind, label, initial, done, onSolved }: {
  day: string;
  kind: string;
  label: string;
  initial: () => S;
  done: PuzzleResult | null;
  onSolved: (result: PuzzleResult, streak: number | undefined) => void;
}) {
  const { profileId } = useApp();
  const saved = useMemo(() => load<S>(day, kind), [day, kind]);
  const [state, setState] = useState<S>(() => saved?.state ?? initial());
  const [checks, setChecks] = useState(saved?.checks ?? 0);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<PuzzleResult | null>(done);
  const [elapsed, setElapsed] = useState(saved?.elapsed ?? 0);
  const startedAt = useRef(Date.now() - (saved?.elapsed ?? 0) * 1000);

  useEffect(() => {
    if (result) return;
    const t = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)), 1000);
    return () => window.clearInterval(t);
  }, [result]);
  useEffect(() => {
    if (!result) store(day, kind, { state, elapsed, checks });
  }, [day, kind, state, elapsed, checks, result]);

  /** Envoie la réponse ; `wrong` : le message à afficher si elle est fausse. */
  const submit = useCallback(async (answer: string, wrong: string) => {
    if (profileId === null || result) return;
    const seconds = Math.max(1, Math.floor((Date.now() - startedAt.current) / 1000));
    try {
      const r = await puzzleService.submit(profileId, day, kind, answer, seconds, checks);
      if (r.correct && r.result) {
        setResult(r.result);
        store(day, kind, null);
        onSolved(r.result, r.streak);
      } else {
        setChecks((x) => x + 1);
        setMessage(wrong);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Impossible de vérifier pour l’instant.');
    }
  }, [profileId, result, day, kind, checks, onSolved]);

  const share = useCallback(async () => {
    if (!result) return;
    const text = `AnliQuiz · casse-tête du ${dayLabel(day)} · ${label} : résolu en ${duration(result.seconds)} 🧩`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setMessage('Résultat copié : colle-le dans un message.');
      }
    } catch {
      /* partage annulé */
    }
  }, [result, day, label]);

  const edit = useCallback((next: S | ((s: S) => S)) => {
    setMessage(null);
    setState(next);
  }, []);

  return { state, setState: edit, elapsed: result?.seconds ?? elapsed, checks, result, message, setMessage, submit, share };
}
