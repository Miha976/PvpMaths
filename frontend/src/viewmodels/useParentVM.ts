import { useCallback, useEffect, useState } from 'react';
import type { ParentReport, ParentStatus, SkillStatus } from '../models/types';
import { ApiError } from '../services/apiClient';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';

/** L'ordre d'affichage des notions : ce qui demande de l'attention d'abord. */
export const STATUS_ORDER: SkillStatus[] = ['fragile', 'en_cours', 'solide', 'pas_vu'];

/**
 * L'espace parents est fermé par un code à 4 chiffres (gardé sur le serveur, jamais sur l'appareil) :
 * on le choisit à la première visite, puis on le tape à chaque fois.
 * Étapes : `loading` → `create` (pas encore de code) ou `unlock` → `open` (le suivi), `change` (nouveau code).
 */
export function useParentVM() {
  const { profileId } = useApp();
  const [status, setStatus] = useState<ParentStatus | null>(null);
  const [report, setReport] = useState<ParentReport | null>(null);
  const [pin, setPin] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profileId === null) return;
    profileService.parentStatus(profileId).then(setStatus).catch(() => setError('L’espace parents n’a pas pu être chargé (pas de connexion ?).'));
  }, [profileId]);

  const run = useCallback(async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Pas de connexion au serveur.');
    } finally {
      setBusy(false);
    }
  }, []);

  const open = useCallback((code: string) => run(async () => {
    if (profileId === null) return;
    const r = await profileService.report(profileId, code);
    setReport(r);
    setPin(code);
    setStatus((s) => (s ? { ...s, resetAt: null } : s));
    if (r.cancelledReset) setNotice('Quelqu’un avait demandé d’effacer le code (« code oublié »). Comme vous l’avez utilisé, la demande est annulée.');
  }), [profileId, run]);

  /** Premier code (ou nouveau code, avec l'ancien) puis ouverture du suivi. */
  const choose = useCallback((code: string) => run(async () => {
    if (profileId === null) return;
    setStatus(await profileService.setParentPin(profileId, code, pin ?? undefined));
    setChanging(false);
    if (pin) {
      setPin(code);
      setNotice('Le code a été changé.');
    } else {
      const r = await profileService.report(profileId, code);
      setReport(r);
      setPin(code);
    }
  }), [profileId, pin, run]);

  const forget = useCallback(() => run(async () => {
    if (profileId === null) return;
    setStatus(await profileService.forgetParentPin(profileId));
  }), [profileId, run]);

  const step = !status ? 'loading' : report && changing ? 'change' : report ? 'open' : status.hasPin ? 'unlock' : 'create';

  const delta = report && report.week.accuracy !== null && report.previous.accuracy !== null
    ? report.week.accuracy - report.previous.accuracy : null;
  const groups = STATUS_ORDER.map((s) => ({
    status: s,
    skills: report?.skills.filter((k) => k.status === s) ?? [],
  })).filter((g) => g.skills.length);

  return {
    step, status, report, error, notice, busy, delta, groups,
    open, choose, forget,
    startChange: () => { setChanging(true); setError(null); },
    cancelChange: () => setChanging(false),
    dismissNotice: () => setNotice(null),
    print: () => window.print(),
  };
}
