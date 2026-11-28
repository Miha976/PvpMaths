// ---------------------------------------------------------------------------
// Modèles (M de MVVM) : types partagés avec l'API Flask
// ---------------------------------------------------------------------------
export type SkillKey =
  | 'addition' | 'tables' | 'mult10' | 'posees' | 'decimaux' | 'fractions' | 'problemes' | 'mesures' | 'proportion';

export type ThemeKey =
  | 'cuisine' | 'courses' | 'sport' | 'voyage' | 'nature' | 'espace' | 'jeux' | 'maison' | 'temps' | 'loisirs' | 'corps' | 'planete';

export interface Skill {
  key: SkillKey;
  label: string;
  description: string;
  icon: string;
  mental: boolean;
}

export interface ProfileSummary {
  id: number;
  pseudo: string;
  avatar: string;
  xp: number;
  level: number;
}

export interface SkillProgress {
  key: SkillKey;
  label: string;
  icon: string;
  level: number;
  mastered: number;
  answered: number;
  correct: number;
  accuracy: number | null;
}

export interface Badge {
  key: string;
  icon: string;
  label: string;
  description: string;
  earned: boolean;
}

export interface Profile extends ProfileSummary {
  xp_in_level: number;
  xp_for_next: number;
  chrono_best: number;
  duels_played: number;
  duels_won: number;
  best_streak: number;
  stars: number;
  open_mistakes: number;
  total_answered: number;
  total_correct: number;
  skills: SkillProgress[];
  badges: Badge[];
  history: { day: string; answered: number; correct: number }[];
}

export type Visual =
  | { kind: 'posed'; op: string; operands: number[] }
  | { kind: 'division'; dividend: number; divisor: number }
  | { kind: 'fraction'; num: number; den: number };

export interface Question {
  id: string;
  skill: SkillKey;
  level: number;
  prompt: string;
  hints: string[];
  visual: Visual | null;
  unit: string | null;
  decimals: number;
  /** Question à choix : on répond par l'indice du choix. */
  choices: string[] | null;
  /** Thème de la situation de la vie courante (null pour un calcul « nu »). */
  theme: ThemeKey | null;
}

export type PracticeMode = 'training' | 'chrono' | 'review';

export interface SessionStats {
  answered: number;
  correct: number;
  streak: number;
  bestStreak: number;
  xp: number;
}

export interface SessionStart {
  sessionId: string;
  mode: PracticeMode;
  skill: string;
  total: number | null;
  durationMs: number | null;
}

export interface NextResponse {
  done: boolean;
  question?: Question;
  index?: number;
  remainingMs?: number | null;
  stats?: SessionStats;
  summary?: SessionSummary;
}

export interface AnswerResult {
  correct: boolean;
  late: boolean;
  expected: string;
  unit: string | null;
  explanation: string[];
  xpGained: number;
  elapsedMs: number;
  remainingMs: number | null;
  stats: SessionStats;
  leveledUp?: boolean;
  leveledDown?: boolean;
  starGained?: boolean;
  level?: number;
  mastered?: number;
}

export interface SessionSummary extends SessionStats {
  mode: PracticeMode;
  newRecord: boolean;
}

export interface Mistake {
  id: number;
  skill: SkillKey;
  level: number;
  prompt: string;
}

export interface ServerInfo {
  name: string;
  public: boolean;
  port: number;
  hostname: string;
  urls: string[];
}

// ------------------------------------------------------------------- duel
export type DuelSkill = SkillKey | 'mental' | 'all' | 'vraie-vie';

export interface DuelSettings {
  skill: DuelSkill;
  level: number;
  rounds: number;
  roundTime: number;
  theme: ThemeKey | null;
}

export interface DuelPlayer {
  id: number;
  pseudo: string;
  avatar: string;
  score: number;
  connected: boolean;
  correctCount: number;
  streak: number;
  hasAnswered: boolean;
  isHost: boolean;
}

export interface RankingEntry {
  id: number;
  pseudo: string;
  avatar: string;
  score: number;
  correctCount: number;
  rank: number;
  winner: boolean;
}

export type RoomStatus = 'lobby' | 'countdown' | 'question' | 'reveal' | 'finished';

export interface RoomState {
  code: string;
  hostId: number;
  status: RoomStatus;
  settings: DuelSettings;
  roundIndex: number;
  totalRounds: number;
  players: DuelPlayer[];
  ranking: RankingEntry[] | null;
}

export interface RoundQuestion {
  index: number;
  total: number;
  question: Question;
  durationMs: number;
}

export interface RoundReveal {
  index: number;
  expected: string;
  unit: string | null;
  prompt: string;
  explanation: string[];
  results: { id: number; answer: string | null; correct: boolean; timeMs: number | null; gained: number }[];
}

export interface Ack {
  ok: boolean;
  error?: string;
  code?: string;
}
