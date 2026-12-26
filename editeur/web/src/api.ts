export type Matiere = 'geographie' | 'lieux' | 'histoire';
export type Etat = 'brouillon' | 'a_relire' | 'relue' | 'publiee' | 'remplacee';
export type Role = 'auteur' | 'relecteur' | 'admin';
export type Lecture = 'inconnue' | 'extrait' | 'entiere';

export interface Champs {
  niveau: number; question: string; choix: string[]; explication: string; source: string | null; jusqu_au: string | null;
}
export interface Version extends Champs {
  numero: number; etat: Etat; reprise: boolean; revision: number; maj_le: string; auteurs: { id: number; nom: string }[];
}
export interface Fiche { id: string; matiere: Matiere; retiree: boolean; en_jeu: Version | null; en_cours: Version | null; historique?: Version[] }
export interface Source { cle: string; titre: string; url: string; verifie: string; lecture: Lecture; revision: number; questions: number }
export interface Membre { id: number; email: string; nom: string; role: Role; actif: boolean }

export const MATIERES: Record<Matiere, string> = { geographie: '🏝️ Géographie', lieux: '📍 Lieux', histoire: '📜 Histoire' };
export const NIVEAUX: Record<number, string> = { 1: 'Facile', 2: 'Moyen', 3: 'Difficile' };
export const LECTURES: Record<Lecture, string> = { inconnue: 'À revérifier', extrait: 'Lue par extraits', entiere: 'Lue en entier' };

const CLE = 'anliquiz-editeur-jeton';
let jeton = '';
try { jeton = sessionStorage.getItem(CLE) ?? ''; } catch { /* stockage bloqué : on se reconnecte à chaque visite */ }

export const connecte = () => jeton !== '';
export function garderJeton(j: string) {
  jeton = j;
  try { if (j) sessionStorage.setItem(CLE, j); else sessionStorage.removeItem(CLE); } catch { /* idem */ }
}

export class ErreurApi extends Error {
  constructor(message: string, public code: number, public problemes: string[] = []) { super(message); }
}

export async function appel<T>(chemin: string, methode = 'GET', data?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${chemin}`, {
      method: methode,
      headers: { ...(jeton && { Authorization: `Bearer ${jeton}` }), ...(data !== undefined && { 'Content-Type': 'application/json' }) },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  } catch {
    throw new ErreurApi('Le serveur ne répond pas. Vérifie ta connexion, puis réessaie.', 0);
  }
  const corps = await r.json().catch(() => null);
  if (!r.ok) throw new ErreurApi(corps?.message ?? 'Une erreur est survenue. Réessaie.', r.status, corps?.problemes ?? []);
  return corps as T;
}

export const lien = (id: string) => `/questions/${encodeURIComponent(id)}`;
export const jourFr = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const aujourdhui = () => new Date().toLocaleDateString('sv-SE');   // AAAA-MM-JJ, à l'heure locale
