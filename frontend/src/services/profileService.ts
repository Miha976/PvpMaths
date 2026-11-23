import type { Mistake, Profile, ProfileSummary, ServerInfo, Skill } from '../models/types';
import { request } from './apiClient';

export const profileService = {
  list: () => request<ProfileSummary[]>('/profiles'),
  get: (id: number) => request<Profile>(`/profiles/${id}`),
  create: (pseudo: string, avatar: string) => request<Profile>('/profiles', { method: 'POST', json: { pseudo, avatar } }),
  update: (id: number, avatar: string) => request<Profile>(`/profiles/${id}`, { method: 'PATCH', json: { avatar } }),
  remove: (id: number) => request<void>(`/profiles/${id}`, { method: 'DELETE' }),
  mistakes: (id: number) => request<Mistake[]>(`/profiles/${id}/mistakes`),
  avatars: () => request<string[]>('/avatars'),
  skills: () => request<Skill[]>('/skills'),
  serverInfo: () => request<ServerInfo>('/server-info'),
  health: () => request<{ status: string }>('/health'),
};
