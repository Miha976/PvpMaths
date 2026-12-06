import { useCallback, useEffect, useRef, useState } from 'react';
import type { Enigma, EnigmaReward, EnigmaResult } from '../models/types';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';
import { useAnswerInput } from './useAnswerInput';

/**
 * Une bouteille d'Odile Brouillon : le message, puis les étapes expliquées par le membre d'équipage.
 * Une erreur donne une piste et on réessaie ; une deuxième, la correction, et on continue (jamais bloqué).
 */
export function useEnigmaVM(eid: string) {
  const { profileId, refreshProfile } = useApp();
  const [enigma, setEnigma] = useState<Enigma | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<'intro' | 'step' | 'treasure'>('intro');
  const [step, setStep] = useState(0);
  /** Correction de l'étape (juste, ou donnée après deux essais). */
  const [result, setResult] = useState<EnigmaResult | null>(null);
  /** Premier essai raté : la piste, et la réponse qui était fausse. */
  const [retry, setRetry] = useState<(EnigmaResult & { given: string }) | null>(null);
  const [given, setGiven] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [reward, setReward] = useState<EnigmaReward | null>(null);
  const [fragments, setFragments] = useState<{ trouves: number; total: number } | null>(null);
  const [secrets, setSecrets] = useState<{ trouves: number; total: number } | null>(null);

  useEffect(() => {
    if (profileId === null) return;
    let off = false;
    profileService.enigma(profileId, eid).then((e) => {
      if (off) return;
      setEnigma(e);
      if (e.resolue) {
        setReward(e.recompense);
        setPhase('treasure');
      } else if (e.etape > 0 || e.essais > 0) {
        setStep(e.etape);
        setPhase('step');
      }
    }).catch((err: Error) => !off && setError(err.message));
    return () => {
      off = true;
    };
  }, [profileId, eid]);

  // au trésor : où en est la carte d'Odile
  useEffect(() => {
    if (phase !== 'treasure' || profileId === null) return;
    profileService.enigmas(profileId).then((m) => {
      setFragments(m.fragments);
      setSecrets({ trouves: m.secrets.filter((s) => s.trouve).length, total: m.secrets.length });
    }).catch(() => undefined);
  }, [phase, profileId]);

  const clearInput = useRef<() => void>(() => undefined);
  const submit = useCallback(async (value: string) => {
    if (profileId === null || sending || result) return;
    setSending(true);
    setGiven(value);
    try {
      const r = await profileService.answerEnigma(profileId, eid, step, value);
      if (r.next) {
        setResult(r);
        setRetry(null);
        if (r.recompense) {
          setReward(r.recompense);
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
  }, [profileId, eid, step, sending, result, refreshProfile]);

  const current = enigma?.etapes[Math.min(step, (enigma?.etapes.length ?? 1) - 1)] ?? null;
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
    enigma, error, phase, step, current, result, retry, given, sending, reward, fragments, secrets, input, canAnswer,
    start: () => setPhase('step'),
    submit,
    pick: (i: number) => void submit(String(i)),
    next,
  };
}

export type EnigmaVM = ReturnType<typeof useEnigmaVM>;
