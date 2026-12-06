import { useCallback, useEffect, useRef, useState } from 'react';
import type { EnigmaResult, Finale, FinaleReward } from '../models/types';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';
import { useAnswerInput } from './useAnswerInput';

/**
 * L'Île Oubliée, en solo : l'arrivée, puis six étapes expliquées par l'équipage (une piste après la première
 * erreur, la correction après la deuxième), et l'île dit son nom.
 */
export function useFinaleVM() {
  const { profileId, refreshProfile } = useApp();
  const [finale, setFinale] = useState<Finale | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<'intro' | 'step' | 'treasure'>('intro');
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<EnigmaResult | null>(null);
  const [retry, setRetry] = useState<(EnigmaResult & { given: string }) | null>(null);
  const [given, setGiven] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [reward, setReward] = useState<FinaleReward | null>(null);

  useEffect(() => {
    if (profileId === null) return;
    let off = false;
    profileService.finale(profileId).then((f) => {
      if (off) return;
      setFinale(f);
      if (f.resolue) {
        setReward(f.recompense);
        setPhase('treasure');
      } else if (f.etape > 0 || f.essais > 0) {
        setStep(f.etape);
        setPhase('step');
      }
    }).catch((err: Error) => !off && setError(err.message));
    return () => {
      off = true;
    };
  }, [profileId]);

  const clearInput = useRef<() => void>(() => undefined);
  const submit = useCallback(async (value: string) => {
    if (profileId === null || sending || result) return;
    setSending(true);
    setGiven(value);
    try {
      const r = await profileService.answerFinale(profileId, step, value);
      if (r.next) {
        setResult(r);
        setRetry(null);
        if (r.recompense) {
          setReward(r.recompense as FinaleReward);
          void refreshProfile();
        }
      } else {
        setRetry({ ...r, given: value });
        setGiven(null);
        // on réessaie dans une case vide
        clearInput.current();
      }
    } catch (e) {
      setError((e as Error).message);
      setGiven(null);
    } finally {
      setSending(false);
    }
  }, [profileId, step, sending, result, refreshProfile]);

  const current = finale?.etapes[Math.min(step, (finale?.etapes.length ?? 1) - 1)] ?? null;
  const canAnswer = phase === 'step' && !result && !sending;
  const input = useAnswerInput((v) => void submit(v), canAnswer && !current?.question.choices);
  clearInput.current = input.clear;

  const next = () => {
    input.clear();
    setGiven(null);
    setResult(null);
    setRetry(null);
    if (reward) setPhase('treasure');
    else setStep((s) => s + 1);
  };

  return {
    finale, error, phase, step, current, result, retry, given, sending, reward, input, canAnswer,
    start: () => setPhase('step'),
    pick: (i: number) => void submit(String(i)),
    next,
  };
}

export type FinaleVM = ReturnType<typeof useFinaleVM>;
