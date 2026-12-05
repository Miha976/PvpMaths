import { useEffect, useState } from 'react';
import type { ParentReport, SkillStatus } from '../models/types';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';

/** L'ordre d'affichage des notions : ce qui demande de l'attention d'abord. */
export const STATUS_ORDER: SkillStatus[] = ['fragile', 'en_cours', 'solide', 'pas_vu'];

export function useParentVM() {
  const { profileId } = useApp();
  const [report, setReport] = useState<ParentReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profileId === null) return;
    profileService.report(profileId).then(setReport).catch(() => setError('Le suivi n’a pas pu être chargé (pas de connexion ?).'));
  }, [profileId]);

  const delta = report && report.week.accuracy !== null && report.previous.accuracy !== null
    ? report.week.accuracy - report.previous.accuracy : null;
  const groups = STATUS_ORDER.map((status) => ({
    status,
    skills: report?.skills.filter((s) => s.status === status) ?? [],
  })).filter((g) => g.skills.length);

  return { report, error, delta, groups, print: () => window.print() };
}
