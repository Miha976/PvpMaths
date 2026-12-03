import type { Metier, MissionStart } from '../models/types';
import { request } from './apiClient';

/** Missions métiers. Les questions et réponses passent ensuite par `sessionService`, comme en entraînement. */
export const missionService = {
  /** Métiers, missions et étapes, avec les étoiles et les déblocages du profil. */
  catalog: (profileId: number) => request<Metier[]>(`/profiles/${profileId}/metiers`),
  /** `etape` : "metier/mission/etape", par exemple "developpeur/appli-ecole/demande-client". */
  start: (profileId: number, etape: string) =>
    request<MissionStart>('/sessions', { method: 'POST', json: { profileId, mode: 'mission', etape } }),
};
