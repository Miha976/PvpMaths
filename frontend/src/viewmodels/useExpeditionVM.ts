import { useCallback, useEffect, useRef, useState } from 'react';
import type { EnigmaResult, Expedition } from '../models/types';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';
import { useAnswerInput } from './useAnswerInput';

const SYNC_MS = 2000;

/**
 * L'Île Oubliée à deux. Le serveur tient l'expédition : l'étape en cours, à qui c'est le tour, et la dernière
 * réponse (avec sa piste ou sa correction). Chaque appareil l'interroge toutes les 2 secondes.
 * Quand une étape est finie, chacun lit la correction à son rythme (`seen`) avant de passer à la suivante.
 */
export function useExpeditionVM(xid: number) {
  const { profileId, refreshProfile } = useApp();
  const [x, setX] = useState<Expedition | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  /** Dernière étape dont j'ai lu la correction (-1 : aucune). */
  const [seen, setSeen] = useState<number | null>(null);
  const [given, setGiven] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (profileId === null || busy.current) return;
    try {
      const e = await profileService.expedition(profileId, xid);
      setX(e);
      // en ouvrant l'expédition en cours de route, on ne relit pas les corrections passées
      setSeen((s) => (s === null ? e.etape - 1 - (e.dernier?.next && e.dernier.etape === e.etape - 1 ? 1 : 0) : s));
      if (e.etape > 0 || e.essais > 0) setStarted(true);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [profileId, xid]);

  useEffect(() => {
    void load();
  }, [load]);

  const resolue = x?.resolue ?? false;
  useEffect(() => {
    if (resolue) return;
    const t = window.setInterval(() => void load(), SYNC_MS);
    return () => window.clearInterval(t);
  }, [load, resolue]);

  const myTurn = !!x && x.tour === x.role;
  const total = x?.finale.etapes.length ?? 6;
  // l'étape montrée : celle dont la correction n'est pas encore lue, sinon l'étape en cours
  const d = x?.dernier ?? null;
  const showCorrection = !!x && !!d && d.next && seen !== null && d.etape > seen && d.etape === x.etape - 1;
  const shownIndex = x ? (showCorrection ? d!.etape : Math.min(x.etape, total - 1)) : 0;
  const result: EnigmaResult | null = showCorrection ? d : null;
  const retry = x && d && !d.next && d.etape === x.etape && !showCorrection ? { ...d, given: d.reponse } : null;
  const done = !!x && x.resolue && seen !== null && seen >= total - 1;
  const canAnswer = !!x && x.aBord && started && myTurn && !showCorrection && !sending && !x.resolue;

  const clearInput = useRef<() => void>(() => undefined);
  const submit = useCallback(async (value: string) => {
    if (profileId === null || !x || !canAnswer) return;
    setSending(true);
    busy.current = true;
    setGiven(value);
    try {
      const r = await profileService.answerExpedition(profileId, xid, x.etape, value);
      if (r.recompense) void refreshProfile();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      busy.current = false;
      setSending(false);
      setGiven(null);
      clearInput.current();
      await load();
    }
  }, [profileId, xid, x, canAnswer, load, refreshProfile]);

  const step = x?.finale.etapes[shownIndex] ?? null;
  const input = useAnswerInput((v) => void submit(v), canAnswer && !step?.question.choices);
  clearInput.current = input.clear;

  const next = () => {
    input.clear();
    if (d) setSeen(d.etape);
  };

  const cancel = async () => {
    if (profileId === null) return;
    await profileService.cancelExpedition(profileId, xid).catch(() => undefined);
  };

  const me = x ? x[x.role] : null;
  const friend = x ? x[x.role === 'capitaine' ? 'matelot' : 'capitaine'] : null;
  return {
    x, error, started, start: () => setStarted(true), me, friend, myTurn, total, shownIndex, step, result, retry,
    given, sending, canAnswer, input, next, done, cancel,
    /** La réponse montrée avec la correction (la mienne ou celle de l'ami). */
    shownAnswer: result ? (d?.reponse ?? '') : null,
    /** Qui a répondu à l'étape montrée (pour la correction). */
    answeredBy: d && showCorrection ? (d.par === x!.role ? me : friend) : null,
    pick: (i: number) => void submit(String(i)),
  };
}

export type ExpeditionVM = ReturnType<typeof useExpeditionVM>;
