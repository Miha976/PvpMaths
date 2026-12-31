// ---------------------------------------------------------------------------
// Modèles (M de MVVM) : types partagés avec l'API Flask
// ---------------------------------------------------------------------------
export type SkillKey =
  | 'addition' | 'tables' | 'mult10' | 'posees' | 'decimaux' | 'fractions' | 'problemes' | 'mesures' | 'proportion'
  | 'relatifs' | 'litteral' | 'puissances' | 'equations' | 'logique' | 'sciences'
  | CultureKey;

/** Les matières de culture générale sur Mayotte. */
export type CultureKey = 'geographie' | 'lieux' | 'histoire' | 'decouvertes';

export type ThemeKey =
  | 'cuisine' | 'courses' | 'sport' | 'voyage' | 'nature' | 'espace' | 'jeux' | 'maison' | 'temps' | 'loisirs' | 'corps' | 'planete' | 'histoire_sciences' | 'iles' | 'metiers';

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

/** Le chantier naval : une décoration par catégorie. */
export type BoatPart = 'bateau' | 'coque' | 'voile' | 'pavillon';
export type BoatLook = Record<BoatPart, string>;
/** Les bateaux du chantier, de la barque du départ au grand bateau pirate. */
export type Modele = 'barque' | 'voilier' | 'catamaran' | 'goelette' | 'yacht' | 'pirate';
/** Le bateau et ses couleurs, prêts à dessiner. */
export interface BoatPaint {
  /** Absent : un ancien serveur, on dessine le voilier. */
  bateau?: { modele: Modele };
  coque: { wood: string; deck: string; shine?: boolean };
  voile: { colors: string[]; stars?: boolean };
  pavillon: { color: string; symbol?: string; ink?: string };
}
export interface ShopItem {
  id: string;
  key: string;
  category: BoatPart;
  label: string;
  price: number;
  /** Îles terminées qu'il faut pour l'acheter (les grands bateaux). */
  iles: number;
  description?: string;
  paint: NonNullable<BoatPaint[BoatPart]>;
}
export interface Shipyard {
  categories: Record<BoatPart, string>;
  items: ShopItem[];
}
export interface BoatState {
  gold: number;
  look: BoatLook;
  owned: string[];
  paint: BoatPaint;
  /** Îles terminées : elles ouvrent les plus grands bateaux du chantier. */
  iles?: number;
}

export interface Profile extends ProfileSummary {
  /** Le test de placement a été fait (absent sur un serveur pas encore à jour). */
  placed?: boolean;
  /** Pièces d'or (épaves, défi du jour, étoiles) : elles achètent les décorations du bateau. */
  gold: number;
  boat: BoatLook;
  owned: string[];
  boat_paint: BoatPaint;
  /** L'équipage à bord : un membre par île terminée. */
  crew: { metier: string; icone: string }[];
  xp_in_level: number;
  xp_for_next: number;
  chrono_best: number;
  duels_played: number;
  duels_won: number;
  best_streak: number;
  stars: number;
  /** Erreurs à revoir aujourd'hui. */
  open_mistakes: number;
  /** Erreurs bien revues, qui reviendront plus tard pour vérifier. */
  waiting_mistakes: number;
  total_answered: number;
  total_correct: number;
  skills: SkillProgress[];
  /** Géographie, lieux, histoire, sciences et découvertes de Mayotte (absent si le serveur n’est pas encore à jour). */
  mayotte?: SkillProgress[];
  badges: Badge[];
  history: { day: string; answered: number; correct: number }[];
}

export type Visual =
  | { kind: 'posed'; op: string; operands: number[] }
  | { kind: 'division'; dividend: number; divisor: number }
  | { kind: 'fraction'; num: number; den: number }
  /** Casse-têtes : carré magique et pyramide d'additions. null = case cachée ; `ask` = la case demandée (« ? »). */
  | { kind: 'grille'; cells: (number | null)[][]; ask: [number, number] }
  | { kind: 'pyramide'; rows: (number | null)[][]; ask: [number, number] }
  /** Droite graduée : on y place le nombre demandé (la réponse est la graduation choisie). */
  | { kind: 'droite'; min: number; max: number; step: number; labels: number[]; fractions: boolean };

/**
 * Schéma en barres du problème. Avant la réponse, la valeur cherchée (`ask`) vaut null.
 * `ask` : "total", "each", "n", "part", "rest" ou "parts.<i>".
 */
export type Schema =
  | { kind: 'parties'; parts: (number | null)[]; total: number | null; ask: string }
  | { kind: 'groupes'; n: number | null; each: number | null; total: number | null; ask: string }
  | { kind: 'fraction'; num: number; den: number; total: number | null; part: number | null; rest: number | null; ask: string };

/** Une étape guidée : un calcul à refaire (`answer`), ou une ligne d'explication (texte seul). */
export interface GuideStep {
  text: string;
  answer?: number;
  unit?: string | null;
  /** La ligne complète de la correction, montrée une fois l'étape faite. */
  line?: string;
}

export interface Question {
  id: string;
  skill: SkillKey;
  level: number;
  prompt: string;
  hints: string[];
  visual: Visual | null;
  /** Schéma en barres, proposé comme dernier coup de pouce. */
  schema?: Schema | null;
  unit: string | null;
  decimals: number;
  /** Question à choix : on répond par l'indice du choix. */
  choices: string[] | null;
  /** « Remettre dans l'ordre » : les éléments, dans l'ordre affiché ; on répond par leurs positions (« 3142 »). */
  order?: string[] | null;
  /** Thème de la situation de la vie courante (null pour un calcul « nu »). */
  theme: ThemeKey | null;
  /** L'île dont le décor raconte la question (modèles des îles). */
  ile?: { nom: string; icone: string } | null;
  /** Consigne sous l'énoncé, quand la question prend une autre forme (« Quel calcul permet de répondre ? »). */
  ask?: string | null;
}

export type PracticeMode = 'training' | 'chrono' | 'review' | 'daily' | 'epave' | 'carnet' | 'placement';

/** Défi du jour : fait aujourd'hui ?, série en cours, meilleure série, et les 7 derniers jours (le dernier = aujourd'hui). */
export interface DailyStatus {
  today: string;
  done: boolean;
  score: number | null;
  total: number | null;
  streak: number;
  best: number;
  week: { day: string; done: boolean }[];
}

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
  /** Mode mission : état de la traversée, et question de relance (quand on a été rattrapé). */
  race?: RaceState;
  relance?: boolean;
}

export interface AnswerResult {
  correct: boolean;
  late: boolean;
  expected: string;
  /** Réponse fausse : ce qui s'est sans doute passé (« Tu as additionné 14 et 20… »), si on le reconnaît. */
  diagnostic?: string | null;
  /** Le schéma complet, avec la valeur cherchée. */
  schema?: Schema | null;
  /** Droite graduée : la bonne position. */
  value?: number | null;
  /** « On le fait ensemble ? » : le problème découpé en étapes (problème en plusieurs calculs, réponse fausse). */
  guide?: GuideStep[] | null;
  /** Révision d'une erreur du cahier : où elle en est (révisions espacées). */
  review?: ReviewInfo;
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
  race?: RaceState;
  relance?: boolean;
}

export interface SessionSummary extends SessionStats {
  mode: PracticeMode | 'mission';
  newRecord: boolean;
  /** Défi du jour réussi : la série mise à jour et le bonus d'XP. */
  daily?: DailyStatus & { bonus: number; gold: number };
  /** Épave : renflouée ? et les pièces d'or gagnées. */
  epave?: { raised: boolean; gold: number; review?: ReviewInfo | null };
  /** Carnet de bord : la distance réelle de la traversée et l'or gagné (`paid` : encore récompensé aujourd'hui). */
  carnet?: { km: number; gold: number; paid: boolean };
  /** Test de placement : le niveau de départ trouvé (0 = CP … 9 = Expert). */
  placement?: { level: number; grade: string };
  // mode mission
  etape?: string;
  arrived?: boolean;
  stars?: number;
  /** Pièces d'or gagnées par les nouvelles étoiles. */
  gold?: number;
  /** Île terminée : le membre d'équipage qui monte à bord. */
  recrue?: CrewMember & { gold: number };
  /** L'île terminée a fait sortir une nouvelle île de la brume (false : c'était la dernière). */
  ileSuivante?: boolean;
  penalties?: number;
  /** Étape suivante du métier, si elle vient d'être débloquée. */
  next?: string | null;
}

// ---------------------------------------------------------- missions métiers
export type Boat = 'barque' | 'voilier' | 'hors-bord';
/** Paysage autour du lac, selon le métier. */
export type Decor = 'lac' | 'usine' | 'ville' | 'chantier' | 'ferme' | 'foret' | 'port' | 'montagne' | 'stade' | 'observatoire';
/** Ciel et lumière, selon l'histoire de la mission. */
export type Ambiance = 'jour' | 'aube' | 'soir' | 'nuit' | 'orage';

export interface Poursuivant {
  nom: string;
  icone: string;
  texte: string;
}

/** Traversée calculée par le serveur ; le client ne fait que l'animer. */
export interface RaceState {
  length: number;
  position: number;
  /** null : encore sur le quai, la première réponse décide du bateau. */
  boat: Boat | null;
  gap: number;
  maxGap: number;
  phase: 'traversee' | 'relance' | 'arrivee';
  relanceLeft: number;
  penalties: number;
  stars: number;
  /** "embarque:hors-bord", "bateau:voilier", "rattrape", "echappe", "arrivee" */
  events: string[];
}

export interface EtapeCard {
  key: string;
  id: string;
  titre: string;
  /** Ce que la personne rencontrée sur l'île raconte. */
  contexte: string;
  /** Personne qu'on rencontre sur l'île pour cette étape. */
  pnj: { nom: string; icone: string };
  questions: number;
  stars: number;
  unlocked: boolean;
}

export interface MissionCard {
  id: string;
  titre: string;
  decor: Decor;
  ambiance: Ambiance;
  poursuivant: Poursuivant;
  etapes: EtapeCard[];
  unlocked: boolean;
  completed: boolean;
  stars: number;
  maxStars: number;
}

/** Paysage d'une île du monde de l'aventure. */
export type Biome =
  | 'marees' | 'doree' | 'prairie' | 'epices' | 'brumes' | 'echos' | 'stade' | 'jungle' | 'chantier'
  | 'cimes' | 'neon' | 'soie' | 'engrenages' | 'volcan' | 'nuit';
/** Météo propre à une île. */
export type Climat =
  | 'soleil' | 'pluie' | 'orage' | 'neige' | 'brouillard' | 'cendres' | 'etoiles' | 'vapeur' | 'vent'
  | 'petales' | 'farine' | 'chaleur';

/**
 * Chaque métier est une île. Chaque profil a son propre voyage : une île de départ tirée au sort, puis
 * chaque île terminée ouvre la suivante (elle aussi tirée au sort), cachée quelque part dans la brume.
 */
export interface Ile {
  nom: string;
  biome: Biome;
  climat: Climat;
  x: number;
  y: number;
  /** Ancien seuil d'étoiles (ne sert plus à ouvrir l'île). */
  etoiles: number;
  unlocked: boolean;
  /** Place de l'île dans le voyage du profil (0 : île de départ). */
  rang?: number;
  /** Toutes ses étapes ont au moins une étoile : son membre d'équipage est à bord. */
  terminee?: boolean;
  /** L'île à faire (ou à trouver) maintenant. */
  courante?: boolean;
  depart?: boolean;
  /** Ouverte et abordée (ou commencée) : une île ouverte mais pas encore trouvée reste à chercher en mer. */
  trouvee?: boolean;
}

/** Le bateau du profil dans l'archipel, retenu sur le serveur. */
export interface WorldState {
  x: number;
  y: number;
  /** Île où il est amarré, sinon il attend en pleine mer. */
  dock: string | null;
  /** Îles où il a déjà accosté. */
  visited: string[];
  /** Carte explorée (brouillard levé), en hexadécimal : 1 bit par case de 100 px. */
  explored?: string;
}

export interface Metier {
  key: string;
  titre: string;
  icone: string;
  description: string;
  ile: Ile;
  missions: MissionCard[];
}

export interface MissionInfo {
  metier: string;
  metierTitre: string;
  metierIcone: string;
  mission: string;
  missionTitre: string;
  etape: string;
  etapeTitre: string;
  contexte: string;
  decor: Decor;
  ambiance: Ambiance;
  poursuivant: Poursuivant;
  /** Île du métier : c'est vers elle qu'on fait la course en mer. */
  ile: Omit<Ile, 'unlocked'>;
}

export interface MissionStart {
  sessionId: string;
  total: number;
  mission: MissionInfo;
  race: RaceState;
}

export interface Mistake {
  id: number;
  skill: SkillKey;
  level: number;
  prompt: string;
  /** Bonnes réponses espacées déjà données (sur `ReviewInfo.steps`). */
  box: number;
  /** À revoir aujourd'hui ? Sinon, la date de la prochaine révision. */
  due: boolean;
  dueAt: string | null;
}

/** Révisions espacées : 3 bonnes réponses (aujourd'hui, 1 jour plus tard, 4 jours après) pour maîtriser une erreur. */
export interface ReviewInfo {
  box: number;
  mastered: boolean;
  steps: number;
  /** Dans combien de jours elle revient (0 : à revoir tout de suite). */
  inDays: number;
}

export interface ServerInfo {
  name: string;
  public: boolean;
  port: number;
  hostname: string;
  urls: string[];
}

// ------------------------------------------------------------------- duel
export type DuelSkill = SkillKey | 'mental' | 'all' | 'vraie-vie' | 'mayotte';

/** Un sous-thème d'une notion (« Électricité » en sciences) et les niveaux où il existe. */
export interface SkillTopic {
  key: string;
  label: string;
  levels: number[];
}

export interface SkillInfo {
  key: SkillKey;
  label: string;
  minLevel: number;
  maxLevel: number;
  topics: SkillTopic[];
}

export interface DuelSettings {
  skill: DuelSkill;
  level: number;
  /** Sous-thème de la notion (null : tous) ; sans effet avec un thème de situations. */
  topic?: string | null;
  rounds: number;
  /** Ancien réglage (temps unique par question) : remplacé par le temps de chaque question. */
  roundTime?: number;
  theme: ThemeKey | null;
  /** `duel` : chacun son bateau ; `coop` : tout l'équipage sur le même bateau, face au poursuivant d'une île. */
  mode: 'duel' | 'coop';
  /** Équipage : l'île à rejoindre (sinon tirée au hasard). */
  island: string | null;
}

/** L'équipage en mer : l'avance commune sur le poursuivant. */
export interface CrewState {
  gap: number;
  maxGap: number;
  island: string | null;
  rival: { nom: string; icone: string } | null;
  /** Fois où le poursuivant a rattrapé le bateau (on repart quand même). */
  caught: number;
  /** Bonnes réponses de tout l'équipage. */
  correct: number;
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
  crew: CrewState | null;
  /** Partie hébergée par un grand écran (qui peut être coupé un moment), sinon null. */
  screen?: { connected: boolean } | null;
}

export interface RoundQuestion {
  index: number;
  total: number;
  question: Question;
  durationMs: number;
  /** Pour un appareil qui revient en pleine question. */
  remainingMs?: number;
}

export interface RoundReveal {
  index: number;
  expected: string;
  unit: string | null;
  prompt: string;
  explanation: string[];
  results: { id: number; answer: string | null; correct: boolean; timeMs: number | null; gained: number }[];
  /** Équipage : combien ont trouvé, et ce que ça change à l'avance (+1, 0, −1). */
  crew?: { found: number; of: number; move: number; gap: number };
}

export interface Ack {
  ok: boolean;
  error?: string;
  code?: string;
  /** Grand écran : la clé qui lui permet de revenir dans sa partie. */
  key?: string;
}

// ------------------------------------------------------------ suivi des parents
export type SkillStatus = 'solide' | 'en_cours' | 'fragile' | 'pas_vu';
export interface ReportWeek {
  answered: number;
  correct: number;
  accuracy: number | null;
  minutes: number;
  days_played: number;
}
export interface ParentReport {
  pseudo: string;
  from: string;
  to: string;
  week: ReportWeek;
  previous: ReportWeek;
  days: { day: string; answered: number; minutes: number }[];
  skills: {
    key: SkillKey; label: string; icon: string; level: number; mastered: number;
    answered: number; accuracy: number | null; recent_answered: number; recent_accuracy: number | null;
    status: SkillStatus; status_label: string;
  }[];
  mistakes: {
    skill: SkillKey; label: string; count: number; open: number;
    examples: { prompt: string; given: string | null; expected: string }[];
  }[];
  advice: string[];
}
export interface ParentStatus {
  hasPin: boolean;
  /** « Code oublié » demandé : le code sera effacé à cette date (ISO), sauf si on l'utilise d'ici là. */
  resetAt: string | null;
}

// ------------------------------------------------------------------ équipage
export interface CrewMember {
  metier: string;
  nom: string;
  icone: string;
  /** Ce qu'il fait à bord. */
  role: string;
  metierTitre: string;
  metierIcone: string;
}
/** Une place de l'équipage, dans l'ordre du voyage. */
export interface CrewSlotFound extends CrewMember {
  recruited: boolean;
  done: number;
  total: number;
  ile: { nom: string; unlocked: boolean; trouvee: true; rang: number };
}
/** Île pas encore trouvée (dans la brume, ou sortie de la brume mais pas encore abordée) : rien ne la trahit. */
export interface CrewSlotHidden {
  recruited: false;
  done: number;
  total: number;
  metier: null;
  ile: { nom: null; unlocked: boolean; trouvee: false; rang: number };
}
export type CrewSlot = CrewSlotFound | CrewSlotHidden;

// ------------------------------------------------------------------ énigmes (bouteilles à la mer)
export interface CrewMemberInfo {
  metier: string;
  nom: string;
  icone: string;
  role: string;
  metierTitre: string;
  metierIcone: string;
}

/** Une bouteille sur la carte : lisible si son membre d'équipage est à bord. */
export interface Bottle {
  id: string;
  titre: string;
  icone: string;
  x: number;
  y: number;
  membre: CrewMemberInfo;
  /** Bouteille à deux bouchons : le deuxième membre d'équipage qu'il faut à bord. */
  aide: CrewMemberInfo | null;
  lisible: boolean;
  resolue: boolean;
  /** La dernière bouteille d'Odile : elle ne se lit qu'une fois toutes les autres résolues. */
  derniere: boolean;
  /** Pour la dernière : combien de bouteilles d'Odile il reste à résoudre avant de pouvoir la lire. */
  attente: number;
  etape: number;
  etapes: number;
}

export interface JournalPage {
  id: string;
  titre: string;
  texte: string;
  /** Une page des secrets du brouillard (bouteille à deux bouchons), pas du journal d'Odile. */
  secret: boolean;
}

/** Un secret du brouillard : ce qu'il faudra pour aborder l'Île Oubliée. */
export interface FogSecret {
  id: string;
  nom: string;
  icone: string;
  trouve: boolean;
  membres: CrewMemberInfo[];
}

export interface EnigmaMap {
  bouteilles: Bottle[];
  /** `pieces` : les cases de la carte trouvées (1 = en haut à gauche, ligne par ligne). */
  fragments: { trouves: number; total: number; pieces: number[] };
  carte: { cols: number; rows: number; monde: [number, number]; ile: { x: number; y: number } };
  secrets: FogSecret[];
  journal: JournalPage[];
  ileOubliee: ForgottenIsland;
}

/** L'Île Oubliée : ce qu'il faut pour qu'elle sorte du brouillard, et si on la connaît déjà. */
export interface ForgottenIsland {
  x: number;
  y: number;
  carte: { trouves: number; total: number };
  secrets: { trouves: number; total: number };
  ouverte: boolean;
  resolue: boolean;
  /** Son vrai nom, une fois la finale résolue. */
  nom: string | null;
}

/** Une étape de la finale : comme une étape de bouteille, avec le membre d'équipage et le secret qui sert. */
export interface FinaleStep extends EnigmaStep {
  membre: CrewMemberInfo;
  /** Icône du secret du brouillard repris à cette étape ('' : aucun). */
  secret: string;
}

export interface FinaleReward extends EnigmaReward {
  nom: string;
}

/** La grande énigme finale de l'Île Oubliée. */
export interface Finale {
  titre: string;
  icone: string;
  arrivee: string;
  coco: string;
  etapes: FinaleStep[];
  etape: number;
  essais: number;
  resolue: boolean;
  recompense: FinaleReward | null;
}

export type ExpeditionRole = 'capitaine' | 'matelot';

/** La finale à deux : le capitaine répond aux étapes 1, 3, 5 ; le matelot aux étapes 2, 4, 6. */
export interface Expedition {
  id: number;
  role: ExpeditionRole;
  capitaine: FriendCard;
  matelot: FriendCard;
  /** Le matelot a ouvert l'invitation. */
  aBord: boolean;
  etape: number;
  essais: number;
  tour: ExpeditionRole | null;
  /** La dernière réponse donnée (par l'un ou l'autre), avec sa correction ou sa piste. */
  dernier: (EnigmaResult & { par: ExpeditionRole; reponse: string | null }) | null;
  resolue: boolean;
  recompense: FinaleReward | null;
  /** Ce que j'ai gagné à l'arrivée (l'or et le badge seulement si ma carte était complète). */
  gain: { xp: number; or: number; trouvee: boolean; dejaTrouvee: boolean } | null;
  finale: Pick<Finale, 'titre' | 'icone' | 'arrivee' | 'coco' | 'etapes'>;
}

export interface ExpeditionSummary {
  id: number;
  role: ExpeditionRole;
  ami: FriendCard;
  aBord: boolean;
  etape: number;
  tour: ExpeditionRole;
}

export interface EnigmaStep {
  id: string;
  /** Ce que le membre d'équipage explique de son métier avant la question. */
  culture: string;
  tableau: { titre?: string; entetes: string[]; lignes: string[][] } | null;
  /** Le métier du membre d'équipage qui explique l'étape. */
  par: string;
  question: Question;
}

export interface EnigmaReward {
  texte: string;
  or: number;
  xp: number;
  journal: JournalPage;
  fragment: number | null;
  secret: { nom: string; icone: string } | null;
}

export interface Enigma {
  id: string;
  titre: string;
  icone: string;
  membre: CrewMemberInfo;
  aide: CrewMemberInfo | null;
  decouverte: string;
  message: string;
  coco: string | null;
  etapes: EnigmaStep[];
  /** Étape en cours (= nombre d'étapes si résolue). */
  etape: number;
  essais: number;
  resolue: boolean;
  recompense: EnigmaReward | null;
}

export interface EnigmaResult {
  correct: boolean;
  etape: number;
  /** true : on passe à l'étape suivante (juste, ou correction donnée après deux essais). */
  next: boolean;
  diagnostic?: string | null;
  hint?: string | null;
  expected?: string;
  unit?: string | null;
  explanation?: string[];
  recompense?: EnigmaReward | FinaleReward;
}

/** Un ami (ou une demande) dans la liste : de quoi le reconnaître. */
export interface FriendCard {
  id: number;
  pseudo: string;
  avatar: string;
  level: number;
  /** Dernier jour où il a joué (AAAA-MM-JJ), ou null. */
  dernierJeu: string | null;
}

export interface FriendsState {
  /** Mon code d'ami, à donner (ex. K7P-2QX). */
  code: string;
  amis: FriendCard[];
  /** Demandes reçues, à accepter ou refuser. */
  recues: FriendCard[];
  /** Mes demandes, en attente. */
  envoyees: FriendCard[];
}

/** Ce qu'un ami voit d'un joueur : que des choses dont on peut être fier. */
export interface PlayerStats {
  id: number;
  pseudo: string;
  avatar: string;
  level: number;
  xp: number;
  bateau: BoatPaint;
  etoilesIles: number;
  equipage: { metier: string; icone: string }[];
  equipageTotal: number;
  carte: { trouves: number; total: number };
  secrets: { trouves: number; total: number };
  notions: number;
  defi: { serie: number; record: number };
  duels: { gagnes: number; joues: number };
  chrono: number;
  badges: { icon: string; label: string }[];
  dernierJeu: string | null;
}

export interface FriendStats {
  ami: PlayerStats;
  moi: PlayerStats;
}

/** Un défi entre amis (régate fantôme), tel qu'il apparaît dans les listes. */
export interface ChallengeSummary {
  id: number;
  /** a_terminer : j'ai lancé le défi, ma course n'est pas finie ; a_relever : on me l'a lancé, à moi de jouer ;
   *  en_attente : j'ai fini, l'ami pas encore. */
  statut: 'a_terminer' | 'en_attente' | 'a_relever' | 'termine' | 'expire';
  role: 'from' | 'to';
  ami: { id: number; pseudo: string; avatar: string };
  reglages: DuelSettings;
  creeLe: string;
  gagne: boolean;
  egalite: boolean;
  /** Résultat pas encore regardé par celui qui a fini le premier. */
  nouveau: boolean;
  /** L'ami joue ce défi en ce moment. */
  enDirect: boolean;
}

export interface ChallengeList {
  a_relever: ChallengeSummary[];
  a_terminer: ChallengeSummary[];
  en_attente: ChallengeSummary[];
  resultats: ChallengeSummary[];
}

export interface ChallengeRank {
  id: number;
  pseudo: string;
  avatar: string;
  correct: number;
  score: number;
  winner: boolean;
}

export interface Challenge extends ChallengeSummary {
  total: number;
  moi: { correct: number; score: number; answered: number; fini: boolean };
  /** La course de l'autre, jusqu'où il en est : pour chaque question jouée, juste ou pas, et quand. */
  fantome: { correct: boolean; ms: number }[];
  adversaire: { fini: boolean; enDirect: boolean; answered: number };
  classement: ChallengeRank[] | null;
}

export interface ChallengeQuestion {
  index: number;
  total: number;
  question: Question;
  durationMs: number;
  remainingMs: number;
  fin: false;
}

export interface ChallengeAnswer {
  index: number;
  correct: boolean;
  late: boolean;
  gained: number;
  expected: string;
  unit: string | null;
  explanation: string[];
  fin: boolean;
  classement?: ChallengeRank[] | null;
  statut?: ChallengeSummary['statut'];
}

/** Une grille du casse-tête du jour (sans la solution). */
export interface GridPuzzle {
  type: 'grille';
  kind: 'sudoku4' | 'futoshiki4' | 'sudoku6';
  label: string;
  difficulty: string;
  size: number;
  /** Bloc de sudoku (lignes, colonnes) ; null pour un futoshiki. */
  box: [number, number] | null;
  rules: string;
  /** 0 = case à remplir. */
  givens: number[][];
  /** Futoshiki : [a, b] veut dire « case a < case b » (deux cases voisines). */
  less: [[number, number], [number, number]][];
  /** Déjà réussie aujourd'hui : temps (s) et vérifications ratées. */
  done: { seconds: number; checks: number } | null;
}

/** Le village mystère : qui vit où, qui fait quoi, d'après des indices. */
export interface VillagePuzzle {
  type: 'village';
  kind: 'village3' | 'village4' | 'village4f';
  label: string;
  difficulty: string;
  rules: string;
  people: string[];
  /** La première catégorie : les villages. */
  categories: { label: string; items: string[] }[];
  villages: { name: string; commune: string }[];
  clues: string[];
  done: { seconds: number; checks: number } | null;
}

export type DailyPuzzle = GridPuzzle | VillagePuzzle;

export interface PuzzleDay {
  day: string;
  puzzles: DailyPuzzle[];
  streak: number;
}
