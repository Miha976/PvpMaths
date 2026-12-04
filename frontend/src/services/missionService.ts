import type { Metier, MissionStart, WorldState } from '../models/types';
import { request } from './apiClient';

/** Missions métiers. Les questions et réponses passent ensuite par `sessionService`, comme en entraînement. */
export const missionService = {
  /** Métiers, missions et étapes, avec les étoiles et les déblocages du profil. */
  catalog: (profileId: number) => request<Metier[]>(`/profiles/${profileId}/metiers`),
  /** Le bateau du profil (null s'il n'a jamais navigué). */
  world: (profileId: number) => request<WorldState | null>(`/profiles/${profileId}/monde`),
  saveWorld: (profileId: number, state: WorldState) =>
    request<WorldState>(`/profiles/${profileId}/monde`, { method: 'PUT', json: state }),
  /** `etape` : "metier/mission/etape", par exemple "developpeur/appli-ecole/demande-client". */
  start: (profileId: number, etape: string) =>
    request<MissionStart>('/sessions', { method: 'POST', json: { profileId, mode: 'mission', etape } }),
};
