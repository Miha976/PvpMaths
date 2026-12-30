import { useCallback, useEffect, useMemo, useState } from 'react';
import { BATEAUX } from '../features';
import type { DuelSailor } from '../game/DuelScene';
import type { Challenge, ChallengeAnswer, ChallengeQuestion } from '../models/types';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';
import { useAnswerInput } from './useAnswerInput';
import { extraKey } from '../views/components/Keypad';
import { useCountdown } from './useCountdown';

const COUNTDOWN_MS = 3000;
/** Tant que l'ami n'a pas fini, on regarde où il en est (il peut jouer en même temps). */
const SYNC_MS = 2500;

/**
 * Un défi entre amis : ma course, question par question, chronométrée par le serveur.
 * Le bateau de l'ami avance à son rythme : pour chaque question qu'il a déjà jouée, il « répond » au moment
 * où il avait répondu. S'il joue en même temps, ses réponses arrivent au fur et à mesure.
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

  // la course de l'ami, s'il joue en même temps (ou s'il vient de finir)
  const waiting = !!detail && !detail.adversaire.fini && detail.statut !== 'expire';
  useEffect(() => {
    if (!waiting || profileId === null) return;
    const t = window.setInterval(() => {
      if (document.hidden) return;
      void profileService.challenge(profileId, cid).then((d) => {
        setDetail(d);
        // l'ami vient de finir après moi : le résultat est là (et peut-être un bonus d'XP)
        if (d.classement) void refreshProfile();
      }).catch(() => undefined);
    }, SYNC_MS);
    return () => window.clearInterval(t);
  }, [waiting, profileId, cid, refreshProfile]);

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
  const input = useAnswerInput((v) => void submit(v), canAnswer && !round?.question.choices && !round?.question.order, extraKey(round?.question ?? null));

  // le bateau de l'ami : ses bonnes réponses avant ma question en cours, plus celle-ci s'il y avait déjà
  // répondu à ce moment-là. S'il est derrière moi, ce sont simplement toutes ses réponses jusqu'ici.
  const ghost = detail?.fantome ?? [];
  const elapsed = round ? round.durationMs - remaining : 0;
  const here = round ? ghost[round.index] : undefined;
  const ghostAnswered = !!(here && (phase === 'reveal' || (phase === 'question' && elapsed >= here.ms)));
  const ghostCorrect = useMemo(() => {
    if (phase === 'done' || phase === 'intro') return ghost.filter((g) => g.correct).length;
    const upTo = round ? round.index : 0;
    return ghost.slice(0, upTo).filter((g) => g.correct).length + (ghostAnswered && here?.correct ? 1 : 0);
  }, [ghost, round, phase, ghostAnswered, here]);

  const sailors: DuelSailor[] = useMemo(() => {
    if (!detail || !profile) return [];
    const me = { id: profile.id, pseudo: 'Toi', avatar: profile.avatar, correct: mine.correct, me: true };
    // 👻 : l'ami a fini, c'est sa course enregistrée qui navigue ; sinon c'est lui, en direct ou en pause
    const label = BATEAUX && detail.adversaire.fini ? `${detail.ami.pseudo} 👻` : detail.ami.pseudo;
    return [me, { id: detail.ami.id, pseudo: label, avatar: detail.ami.avatar, correct: ghostCorrect, me: false }];
  }, [detail, profile, mine.correct, ghostCorrect]);

  return {
    detail, error, phase, round, reveal, given, sending, input, canAnswer, remaining, mine, sailors,
    ghost, here, ghostAnswered, countdownRemaining,
    start: () => {
      setStartAt(Date.now() + COUNTDOWN_MS);
      setPhase('countdown');
    },
    pick: (i: number) => void submit(String(i)),
    /** Répondre avec une chaîne : « remettre dans l'ordre » (« 3142 »). */
    submit: (value: string) => void submit(value),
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
