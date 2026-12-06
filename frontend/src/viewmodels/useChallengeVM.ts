import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DuelSailor } from '../game/DuelScene';
import type { Challenge, ChallengeAnswer, ChallengeQuestion } from '../models/types';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';
import { useAnswerInput } from './useAnswerInput';
import { useCountdown } from './useCountdown';

const COUNTDOWN_MS = 3000;

/**
 * Un défi entre amis : ma course, question par question, chronométrée par le serveur.
 * Si l'ami a déjà joué, son bateau fantôme avance à son rythme : il « répond » au moment où il avait répondu.
 */
export function useChallengeVM(cid: number) {
  const { profileId, profile, refreshProfile } = useApp();
  const [detail, setDetail] = useState<Challenge | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<'intro' | 'countdown' | 'question' | 'reveal' | 'done'>('intro');
  const [round, setRound] = useState<ChallengeQuestion | null>(null);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [reveal, setReveal] = useState<ChallengeAnswer | null>(null);
  const [given, setGiven] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [mine, setMine] = useState({ correct: 0, score: 0 });
  const [startAt, setStartAt] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (profileId === null) return;
    try {
      const d = await profileService.challenge(profileId, cid);
      setDetail(d);
      setMine({ correct: d.moi.correct, score: d.moi.score });
      if (d.moi.fini) setPhase('done');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [profileId, cid]);
  useEffect(() => {
    void load();
  }, [load]);

  const fetchQuestion = useCallback(async () => {
    if (profileId === null) return;
    try {
      const r = await profileService.challengeQuestion(profileId, cid);
      if (r.fin) {
        await load();
        setPhase('done');
        return;
      }
      setRound(r);
      setReveal(null);
      setGiven(null);
      setEndAt(Date.now() + r.remainingMs);
      setPhase('question');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [profileId, cid, load]);

  // décompte avant la première question
  const countdownRemaining = useCountdown(phase === 'countdown' ? startAt : null);
  useEffect(() => {
    if (phase === 'countdown' && startAt !== null && countdownRemaining <= 0) void fetchQuestion();
  }, [phase, startAt, countdownRemaining, fetchQuestion]);

  const submit = useCallback(async (value: string | null) => {
    if (profileId === null || !round || sending || phase !== 'question') return;
    setSending(true);
    setGiven(value);
    try {
      const r = await profileService.challengeAnswer(profileId, cid, round.index, value);
      setReveal(r);
      setMine((m) => ({ correct: m.correct + (r.correct ? 1 : 0), score: m.score + r.gained }));
      setPhase('reveal');
      if (r.fin) void refreshProfile();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }, [profileId, cid, round, sending, phase, refreshProfile]);

  const remaining = useCountdown(phase === 'question' ? endAt : null);
  // temps écoulé : la question compte comme ratée
  useEffect(() => {
    if (phase === 'question' && endAt !== null && remaining <= 0 && !sending) void submit(null);
  }, [phase, endAt, remaining, sending, submit]);

  const canAnswer = phase === 'question' && !sending && given === null;
  const input = useAnswerInput((v) => void submit(v), canAnswer && !round?.question.choices);

  // le fantôme : ses bonnes réponses jusqu'ici, la question en cours comprise s'il y avait déjà répondu
  const ghost = detail?.fantome ?? null;
  const elapsed = round ? round.durationMs - remaining : 0;
  const ghostAnswered = !!(ghost && round && (phase === 'reveal' || (phase === 'question' && elapsed >= ghost[round.index].ms)));
  const ghostCorrect = useMemo(() => {
    if (!ghost) return 0;
    if (phase === 'done') return ghost.filter((g) => g.correct).length;
    const upTo = round ? round.index : 0;
    return ghost.slice(0, upTo).filter((g) => g.correct).length + (ghostAnswered && round && ghost[round.index].correct ? 1 : 0);
  }, [ghost, round, phase, ghostAnswered]);

  const sailors: DuelSailor[] = useMemo(() => {
    if (!detail || !profile) return [];
    const me = { id: profile.id, pseudo: 'Toi', avatar: profile.avatar, correct: mine.correct, me: true };
    if (!ghost) return [me];
    return [me, { id: detail.ami.id, pseudo: `${detail.ami.pseudo} 👻`, avatar: detail.ami.avatar, correct: ghostCorrect, me: false }];
  }, [detail, profile, mine.correct, ghost, ghostCorrect]);

  return {
    detail, error, phase, round, reveal, given, sending, input, canAnswer, remaining, mine, sailors,
    ghost, ghostAnswered, countdownRemaining,
    start: () => {
      setStartAt(Date.now() + COUNTDOWN_MS);
      setPhase('countdown');
    },
    pick: (i: number) => void submit(String(i)),
    next: () => {
      input.clear();
      if (reveal?.fin) {
        void load().then(() => setPhase('done'));
      } else {
        void fetchQuestion();
      }
    },
  };
}

export type ChallengeVM = ReturnType<typeof useChallengeVM>;
