import type { PuzzleDay } from '../models/types';
import { request } from './apiClient';
import { localDay } from './localDay';

/** Le casse-tête du jour : trois grilles, les mêmes pour tout le monde. */
export const puzzleService = {
  ofDay: (profileId: number) => request<PuzzleDay>(`/profiles/${profileId}/casse-tetes/jour?day=${localDay()}`),
  submit: (profileId: number, day: string, kind: string, grille: string, secondes: number, verifications: number) =>
    request<{ correct: boolean; result?: { seconds: number; checks: number }; streak?: number }>(
      `/profiles/${profileId}/casse-tetes/jour`,
      { method: 'POST', json: { day, kind, grille, secondes, verifications } },
    ),
};
