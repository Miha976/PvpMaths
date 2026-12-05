import type { BoatLook, BoatState, DailyStatus, Mistake, ParentReport, Profile, ProfileSummary, ServerInfo, Shipyard, Skill } from '../models/types';
import type { Wreck } from '../game/world';
import { request } from './apiClient';
import { localDay } from './localDay';

export const profileService = {
  list: () => request<ProfileSummary[]>('/profiles'),
  get: (id: number) => request<Profile>(`/profiles/${id}`),
  create: (pseudo: string, avatar: string) =>
    request<Profile & { token: string }>('/profiles', { method: 'POST', json: { pseudo, avatar } }),
  /** Vérifie un code de profil saisi sur un nouvel appareil. */
  claim: (id: number, token: string) =>
    request<Profile>('/profiles/me', { headers: { 'X-Profile-Id': String(id), 'X-Profile-Token': token } }),
  update: (id: number, avatar: string) => request<Profile>(`/profiles/${id}`, { method: 'PATCH', json: { avatar } }),
  remove: (id: number) => request<void>(`/profiles/${id}`, { method: 'DELETE' }),
  /** Épaves de l'archipel : les erreurs à revoir, chacune à sa place sur la carte. */
  wrecks: (id: number) => request<Wreck[]>(`/profiles/${id}/epaves`),
  daily: (id: number) => request<DailyStatus>(`/profiles/${id}/defi?day=${localDay()}`),
  /** Chantier naval : le catalogue, un achat (en pièces d'or) et le bateau choisi. */
  shipyard: () => request<Shipyard>('/chantier'),
  buy: (id: number, item: string) => request<BoatState>(`/profiles/${id}/chantier/achat`, { method: 'POST', json: { item } }),
  dress: (id: number, look: BoatLook) => request<BoatState>(`/profiles/${id}/bateau`, { method: 'PUT', json: look }),
  /** Suivi des parents : la semaine, les notions solides ou fragiles, les erreurs fréquentes. */
  report: (id: number) => request<ParentReport>(`/profiles/${id}/suivi?day=${localDay()}`),
  mistakes: (id: number) => request<Mistake[]>(`/profiles/${id}/mistakes`),
  avatars: () => request<string[]>('/avatars'),
  skills: () => request<Skill[]>('/skills'),
  serverInfo: () => request<ServerInfo>('/server-info'),
  health: () => request<{ status: string }>('/health'),
};
