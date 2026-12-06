import type { Challenge, ChallengeAnswer, ChallengeList, ChallengeQuestion, DuelSettings, FriendStats, FriendsState, BoatLook, BoatState, CrewSlot, Enigma, EnigmaMap, EnigmaResult, Expedition, ExpeditionSummary, Finale, DailyStatus, Mistake, ParentReport, ParentStatus, Profile, ProfileSummary, ServerInfo, Shipyard, Skill } from '../models/types';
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
  /** Le secret de l'archipel : les bouteilles, les fragments de carte et le journal d'Odile. */
  enigmas: (id: number) => request<EnigmaMap>(`/profiles/${id}/enigmes`),
  finale: (id: number) => request<Finale>(`/profiles/${id}/ile-oubliee`),
  answerFinale: (id: number, etape: number, reponse: string) =>
    request<EnigmaResult>(`/profiles/${id}/ile-oubliee`, { method: 'POST', json: { etape, reponse } }),
  expeditions: (id: number) => request<ExpeditionSummary[]>(`/profiles/${id}/expeditions`),
  createExpedition: (id: number, ami: number) => request<Expedition>(`/profiles/${id}/expeditions`, { method: 'POST', json: { ami } }),
  expedition: (id: number, xid: number) => request<Expedition>(`/profiles/${id}/expeditions/${xid}`),
  answerExpedition: (id: number, xid: number, etape: number, reponse: string) =>
    request<EnigmaResult>(`/profiles/${id}/expeditions/${xid}`, { method: 'POST', json: { etape, reponse } }),
  cancelExpedition: (id: number, xid: number) =>
    request<ExpeditionSummary[]>(`/profiles/${id}/expeditions/${xid}`, { method: 'DELETE' }),
  enigma: (id: number, eid: string) => request<Enigma>(`/profiles/${id}/enigmes/${eid}`),
  answerEnigma: (id: number, eid: string, etape: number, reponse: string) =>
    request<EnigmaResult>(`/profiles/${id}/enigmes/${eid}`, { method: 'POST', json: { etape, reponse } }),
  daily: (id: number) => request<DailyStatus>(`/profiles/${id}/defi?day=${localDay()}`),
  /** L'équipage : 15 places, une par île. */
  crew: (id: number) => request<CrewSlot[]>(`/profiles/${id}/equipage`),
  /** Chantier naval : le catalogue, un achat (en pièces d'or) et le bateau choisi. */
  shipyard: () => request<Shipyard>('/chantier'),
  buy: (id: number, item: string) => request<BoatState>(`/profiles/${id}/chantier/achat`, { method: 'POST', json: { item } }),
  dress: (id: number, look: BoatLook) => request<BoatState>(`/profiles/${id}/bateau`, { method: 'PUT', json: look }),
  /** Suivi des parents : la semaine, les notions solides ou fragiles, les erreurs fréquentes. */
  report: (id: number, pin: string) =>
    request<ParentReport & { cancelledReset: boolean }>(`/profiles/${id}/suivi`, { method: 'POST', json: { pin, day: localDay() } }),
  /** Le code de l'espace parents : existe-t-il ? le choisir, le changer, « code oublié ». */
  parentStatus: (id: number) => request<ParentStatus>(`/profiles/${id}/parents`),
  setParentPin: (id: number, pin: string, current?: string) =>
    request<ParentStatus>(`/profiles/${id}/parents/code`, { method: 'POST', json: { pin, current } }),
  forgetParentPin: (id: number) => request<ParentStatus>(`/profiles/${id}/parents/oubli`, { method: 'POST' }),
  /** Les amis : mon code, ajouter avec un code, accepter, refuser ou retirer, voir les stats d'un ami. */
  friends: (id: number) => request<FriendsState>(`/profiles/${id}/amis`),
  addFriend: (id: number, code: string) =>
    request<FriendsState & { statut: 'envoyee' | 'amis'; ami: { pseudo: string } }>(`/profiles/${id}/amis`, { method: 'POST', json: { code } }),
  acceptFriend: (id: number, fid: number) => request<FriendsState>(`/profiles/${id}/amis/${fid}/accepter`, { method: 'POST' }),
  removeFriend: (id: number, fid: number) => request<FriendsState>(`/profiles/${id}/amis/${fid}`, { method: 'DELETE' }),
  friend: (id: number, fid: number) => request<FriendStats>(`/profiles/${id}/amis/${fid}`),
  /** Défis entre amis (régate fantôme) : la liste, lancer, et jouer sa course question par question. */
  challenges: (id: number) => request<ChallengeList>(`/profiles/${id}/defis`),
  challenge: (id: number, cid: number) => request<Challenge>(`/profiles/${id}/defis/${cid}`),
  createChallenge: (id: number, ami: number, reglages: Partial<DuelSettings>) =>
    request<Challenge>(`/profiles/${id}/defis`, { method: 'POST', json: { ami, reglages } }),
  challengeQuestion: (id: number, cid: number) =>
    request<ChallengeQuestion | (ChallengeAnswer & { fin: true })>(`/profiles/${id}/defis/${cid}/question`, { method: 'POST' }),
  challengeAnswer: (id: number, cid: number, index: number, reponse: string | null) =>
    request<ChallengeAnswer>(`/profiles/${id}/defis/${cid}/reponse`, { method: 'POST', json: { index, reponse } }),
  mistakes: (id: number) => request<Mistake[]>(`/profiles/${id}/mistakes`),
  avatars: () => request<string[]>('/avatars'),
  skills: () => request<Skill[]>('/skills'),
  serverInfo: () => request<ServerInfo>('/server-info'),
  health: () => request<{ status: string }>('/health'),
};
