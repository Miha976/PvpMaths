import { PEDAGOGIE } from '../features';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnswerResult, PracticeMode, Question, SessionStats, SessionSummary } from '../models/types';
import { sessionService } from '../services/sessionService';
import { useApp } from './AppViewModel';
import { useAnswerInput } from './useAnswerInput';
import { useCountdown } from './useCountdown';
import { hintCount } from '../views/components/Hints';
import { extraKey } from '../views/components/Keypad';

export type PracticePhase = 'loading' | 'question' | 'feedback' | 'done' | 'error';

const EMPTY_STATS: SessionStats = { answered: 0, correct: 0, streak: 0, bestStreak: 0, xp: 0 };

/**
 * Vue-modèle des modes solo : entraînement adaptatif, défi chrono, cahier d'erreurs.
 * Toute la logique de déroulement est ici ; l'écran ne fait qu'afficher l'état et relayer les actions.
 */
export function usePracticeVM(mode: PracticeMode, skill?: string) {
  const { profileId, refreshProfile } = useApp();
  const [phase, setPhase] = useState<PracticePhase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [index, setIndex] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [stats, setStats] = useState<SessionStats>(EMPTY_STATS);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [hintsShown, setHintsShown] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [chronoEnd, setChronoEnd] = useState<number | null>(null);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const sessionRef = useRef<string | null>(null);
  const busy = useRef(false);

  const remainingMs = useCountdown(chronoEnd);

  const fail = (e: unknown) => {
    setError((e as Error).message);
    setPhase('error');
  };

  const loadNext = useCallback(async () => {
    const sid = sessionRef.current;
    if (!sid) return;
    try {
      const res = await sessionService.next(sid);
      if (res.done) {
        setSummary(res.summary ?? null);
        setChronoEnd(null);
        setPhase('done');
        void refreshProfile();
        return;
      }
      setQuestion(res.question!);
      setIndex(res.index ?? 0);
      setHintsShown(0);
      setPicked(null);
      setResult(null);
      if (res.stats) setStats(res.stats);
      if (res.remainingMs != null) setChronoEnd(Date.now() + res.remainingMs);
      setPhase('question');
    } catch (e) {
      fail(e);
    }
  }, [refreshProfile]);

  const submit = useCallback(
    async (value: string) => {
      const sid = sessionRef.current;
      if (!sid || !question || busy.current) return;
      busy.current = true;
      if (question.choices || question.order) setPicked(Number(value));
      try {
        const r = await sessionService.answer(sid, question.id, value, hintsShown);
        setResult(r);
        setStats(r.stats);
        setPhase('feedback');
        if (mode === 'chrono') {
          // en chrono on enchaîne vite : juste le temps de voir si c'est juste
          window.setTimeout(() => void loadNext(), r.correct ? 450 : 1400);
        }
      } catch (e) {
        fail(e);
      } finally {
        busy.current = false;
      }
    },
    [question, hintsShown, mode, loadNext],
  );

  const input = useAnswerInput(submit, phase === 'question' && !question?.choices && !question?.order && question?.visual?.kind !== 'droite', extraKey(question));
  const correctIndex = result && question?.choices ? question.choices.indexOf(result.expected) : null;

  useEffect(() => {
    if (phase === 'question') input.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question?.id]);

  const start = useCallback(async () => {
    if (profileId === null) return;
    setPhase('loading');
    setSummary(null);
    setStats(EMPTY_STATS);
    setChronoEnd(null);
    try {
      const s = await sessionService.start(profileId, mode, skill);
      sessionRef.current = s.sessionId;
      setTotal(s.total);
      setDurationMs(s.durationMs);
      await loadNext();
    } catch (e) {
      fail(e);
    }
  }, [profileId, mode, skill, loadNext]);

  useEffect(() => {
    void start();
  }, [start]);

  // fin du chrono : on demande la suite au serveur, qui clôt la session
  useEffect(() => {
    if (mode === 'chrono' && chronoEnd !== null && remainingMs === 0 && phase === 'question') {
      void loadNext();
    }
  }, [mode, chronoEnd, remainingMs, phase, loadNext]);

  // Entrée pour passer à la question suivante pendant la correction
  useEffect(() => {
    if (phase !== 'feedback' || mode === 'chrono') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void loadNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, mode, loadNext]);

  const quit = useCallback(async () => {
    const sid = sessionRef.current;
    if (sid && phase !== 'done') {
      try {
        await sessionService.finish(sid);
      } catch {
        /* rien à faire : on quitte */
      }
      void refreshProfile();
    }
  }, [phase, refreshProfile]);

  return {
    mode, phase, error, question, index, total, result, stats, summary,
    hintsShown, canShowHint: PEDAGOGIE && !!question && hintsShown < hintCount(question) && mode !== 'chrono' && mode !== 'placement',
    showHint: () => setHintsShown((h) => h + 1),
    remainingMs, durationMs,
    input, submit, next: loadNext, restart: start, quit,
    picked, correctIndex, pick: (i: number) => void submit(String(i)),
  };
}

export type PracticeVM = ReturnType<typeof usePracticeVM>;
