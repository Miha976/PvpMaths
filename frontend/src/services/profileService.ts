import type { DailyStatus, Mistake, Profile, ProfileSummary, ServerInfo, Skill } from '../models/types';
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
  daily: (id: number) => request<DailyStatus>(`/profiles/${id}/defi?day=${localDay()}`),
  mistakes: (id: number) => request<Mistake[]>(`/profiles/${id}/mistakes`),
  avatars: () => request<string[]>('/avatars'),
  skills: () => request<Skill[]>('/skills'),
  serverInfo: () => request<ServerInfo>('/server-info'),
  health: () => request<{ status: string }>('/health'),
};
