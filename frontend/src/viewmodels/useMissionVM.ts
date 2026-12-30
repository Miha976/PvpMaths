import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnswerResult, Boat, MissionInfo, Question, RaceState, SessionStats, SessionSummary } from '../models/types';
import { missionService } from '../services/missionService';
import { sessionService } from '../services/sessionService';
import { useApp } from './AppViewModel';
import { useAnswerInput } from './useAnswerInput';
import { sfx, type Sound } from '../services/sfx';
import { hintCount } from '../views/components/Hints';
import { extraKey } from '../views/components/Keypad';

export type MissionPhase = 'loading' | 'briefing' | 'question' | 'feedback' | 'done' | 'error';

export interface Announcement {
  text: string;
  tone: 'good' | 'bad' | 'info';
  /** Change à chaque événement, pour rejouer l'animation même si le texte est identique. */
  id: number;
}

const EMPTY_STATS: SessionStats = { answered: 0, correct: 0, streak: 0, bestStreak: 0, xp: 0 };
const BOAT_NAMES: Record<Boat, string> = { barque: 'la barque', voilier: 'le voilier', 'hors-bord': 'le hors-bord' };
const BOAT_RANK: Record<Boat, number> = { barque: 0, voilier: 1, 'hors-bord': 2 };

/** Traduit les événements de la course (calculés par le serveur) en une phrase pour l'enfant. */
export function describeEvents(events: string[], before: Boat | null, rival: string, race: RaceState): Announcement | null {
  const parts: { text: string; tone: Announcement['tone'] }[] = [];
  for (const ev of events) {
    const [kind, arg] = ev.split(':') as [string, Boat | undefined];
    if (kind === 'embarque' && arg) {
      parts.push(arg === 'hors-bord'
        ? { text: 'Bonne réponse : tu sautes dans le hors-bord, le plus rapide !', tone: 'good' }
        : { text: 'Tu montes dans la barque. Enchaîne 2 bonnes réponses pour changer de bateau !', tone: 'info' });
    } else if (kind === 'bateau' && arg) {
      const up = before !== null && BOAT_RANK[arg] > BOAT_RANK[before];
      parts.push(up
        ? { text: `2 bonnes réponses d’affilée : tu passes dans ${BOAT_NAMES[arg]} !`, tone: 'good' }
        : { text: `Une erreur : tu passes dans ${BOAT_NAMES[arg]}, plus lent.`, tone: 'bad' });
    } else if (kind === 'rattrape') {
      parts.push({ text: `${rival} te rattrape ! Réponds à ${race.relanceLeft} questions plus faciles pour repartir.`, tone: 'bad' });
    } else if (kind === 'echappe') {
      parts.push({ text: `Tu repars ! ${rival} est derrière toi.`, tone: 'good' });
    } else if (kind === 'arrivee') {
      parts.push({ text: 'Tu accostes au ponton de l’île !', tone: 'good' });
    }
  }
  if (!parts.length) return null;
  const tone = parts.some((p) => p.tone === 'bad') ? 'bad' : parts.some((p) => p.tone === 'good') ? 'good' : 'info';
  return { text: parts.map((p) => p.text).join(' '), tone, id: Date.now() };
}

/**
 * Le son qui accompagne une réponse pendant la course : un seul, le plus important.
 * Arrivée > rattrapé > on repart > changement de bateau > le poursuivant se rapproche > juste ou faux.
 */
export function raceSound(events: string[], before: RaceState | null, after: RaceState, correct: boolean): Sound {
  const has = (kind: string) => events.some((e) => e.split(':')[0] === kind);
  if (has('arrivee')) return 'arrival';
  if (has('rattrape')) return 'caught';
  if (has('echappe')) return 'escape';
  const boat = events.find((e) => e.startsWith('bateau:') || e.startsWith('embarque:'));
  if (boat) {
    const to = boat.split(':')[1] as Boat;
    const from = before?.boat ?? null;
    return (from === null ? to === 'hors-bord' : BOAT_RANK[to] > BOAT_RANK[from]) ? 'boatUp' : 'boatDown';
  }
  if (before && after.phase === 'traversee' && after.gap < before.gap && after.gap <= 1) return 'closer';
  return correct ? 'gate' : 'wrong';
}

/**
 * Vue-modèle d'une étape de mission : présentation du contexte, puis course en mer question par question.
 * Le serveur arbitre tout (justesse, bateau, poursuivant) ; ici on enchaîne les appels et on prépare l'affichage.
 */
export function useMissionVM(etapeKey: string) {
  const { profileId, refreshProfile } = useApp();
  const [phase, setPhase] = useState<MissionPhase>('loading');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<MissionInfo | null>(null);
  const [race, setRace] = useState<RaceState | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [relance, setRelance] = useState(false);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [stats, setStats] = useState<SessionStats>(EMPTY_STATS);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [hintsShown, setHintsShown] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const sessionRef = useRef<string | null>(null);
  const busy = useRef(false);

  const fail = (e: unknown) => {
    setError((e as Error).message);
    setPhase('error');
  };

  const loadNext = useCallback(async () => {
    const sid = sessionRef.current;
    if (!sid || busy.current) return;
    busy.current = true;
    try {
      const res = await sessionService.next(sid);
      if (res.done) {
        setSummary(res.summary ?? null);
        setPhase('done');
        void refreshProfile();
        return;
      }
      setQuestion(res.question!);
      setRelance(!!res.relance);
      if (res.race) setRace(res.race);
      if (res.stats) setStats(res.stats);
      setHintsShown(0);
      setPicked(null);
      setResult(null);
      setPhase('question');
    } catch (e) {
      fail(e);
    } finally {
      busy.current = false;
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
        if (r.race) {
          setAnnouncement(describeEvents(r.race.events, race?.boat ?? null, info?.poursuivant.nom ?? 'Le poursuivant', r.race));
          sfx.play(raceSound(r.race.events, race, r.race, r.correct));
          setRace(r.race);
        }
        setPhase('feedback');
      } catch (e) {
        fail(e);
      } finally {
        busy.current = false;
      }
    },
    [question, hintsShown, race, info],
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
    setAnnouncement(null);
    setQuestion(null);
    try {
      const s = await missionService.start(profileId, etapeKey);
      sessionRef.current = s.sessionId;
      setInfo(s.mission);
      setRace(s.race);
      setPhase('briefing');
    } catch (e) {
      fail(e);
    }
  }, [profileId, etapeKey]);

  useEffect(() => {
    void start();
  }, [start]);

  // Entrée : partir après la présentation, ou continuer après la correction
  useEffect(() => {
    if (phase !== 'feedback' && phase !== 'briefing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void loadNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, loadNext]);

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
    phase, error, info, race, question, relance, result, stats, summary, announcement,
    hintsShown, canShowHint: !!question && hintsShown < hintCount(question),
    showHint: () => setHintsShown((h) => h + 1),
    input, submit, go: loadNext, next: loadNext, restart: start, quit,
    picked, correctIndex, pick: (i: number) => void submit(String(i)),
  };
}

export type MissionVM = ReturnType<typeof useMissionVM>;
