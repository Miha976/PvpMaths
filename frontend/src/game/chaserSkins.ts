/**
 * L'habillage de chaque poursuivant (un par mission, deux par île) : ce qu'on voit sur la mer.
 *
 * - `bateau` : un équipage rival, avec sa coque, sa voile et sa cargaison (le train sur une barge,
 *   les chèvres sur un radeau…) ; il fume ou laisse un long sillage ;
 * - `nuage`, `vague`, `aileron`, `nuee`, `tornade`, `virus` : une menace qui arrive derrière le bateau ;
 * - `ciel` : une heure à tenir (aube, nuit, fête…), le ciel prend sa couleur ;
 * - `brume` : le décor se referme depuis les bords.
 *
 * Le poursuivant est reconnu par son nom ; un nom inconnu (nouvelle mission) est habillé d'après son icône.
 */
export type ChaserSkin =
  | { body: 'bateau'; boat: 'voilier' | 'hors-bord'; hull: string; deck: string; sail: string; cargo: string; fx?: 'fumee' | 'sillage' }
  | { body: 'nuage'; tint: number; fx: 'pluie' | 'grele' | 'neige' | 'orage' }
  | { body: 'vague'; tint: number; foam: number }
  | { body: 'aileron'; count: number }
  | { body: 'nuee' }
  | { body: 'tornade' }
  | { body: 'virus' }
  | { body: 'ciel'; color: number; night?: boolean; fx?: 'artifice' | 'braises' }
  | { body: 'brume'; tint: number };

export type ChaserBehavior = 'menace' | 'rival' | 'echeance' | 'brume' | 'calme';

const SKINS: Record<string, ChaserSkin> = {
  // agriculteur
  'La grêle': { body: 'nuage', tint: 0x8a96a6, fx: 'grele' },
  "La nuée d'étourneaux": { body: 'nuee' },
  // architecte
  "L'orage": { body: 'nuage', tint: 0x4a5463, fx: 'orage' },
  'Le cabinet Béton & Cie': { body: 'bateau', boat: 'voilier', hull: '#8d8f93', deck: '#c4c6c9', sail: '#5e6670', cargo: '🏗️' },
  // astronome
  'Les nuages': { body: 'brume', tint: 0x6b7787 },
  'Le lever de la Lune': { body: 'ciel', color: 0x16224a, night: true },
  // boulanger
  'Le lever du soleil': { body: 'ciel', color: 0xffa24d },
  "L'heure de la fête": { body: 'ciel', color: 0xff9ec7 },
  // conducteur
  'Le train de marchandises': { body: 'bateau', boat: 'voilier', hull: '#3b3b44', deck: '#a0412d', sail: '#2b2b33', cargo: '🚂', fx: 'fumee' },
  'Le train express': { body: 'bateau', boat: 'hors-bord', hull: '#e9eef5', deck: '#d7263d', sail: '#ffffff', cargo: '🚄', fx: 'sillage' },
  // cuisinier
  "L'heure du repas": { body: 'ciel', color: 0xffc163 },
  'La tempête de neige': { body: 'nuage', tint: 0xc9d4e0, fx: 'neige' },
  // développeur
  'Le studio Turbo-Code': { body: 'bateau', boat: 'hors-bord', hull: '#5b2a86', deck: '#22d3ee', sail: '#22d3ee', cargo: '💻', fx: 'sillage' },
  'Le virus Glouton': { body: 'virus' },
  // entraîneur
  "L'équipe des Requins": { body: 'aileron', count: 3 },
  'Le club des Chamois': { body: 'bateau', boat: 'voilier', hull: '#7a4e2d', deck: '#d9b98c', sail: '#f2e6c9', cargo: '🐐' },
  // forestier
  'Le brouillard': { body: 'brume', tint: 0xdfe6ee },
  'Les premiers randonneurs': { body: 'bateau', boat: 'voilier', hull: '#2f6b3a', deck: '#c9a46a', sail: '#ff8c42', cargo: '🎒' },
  // ingénieur
  'La chocolaterie rivale': { body: 'bateau', boat: 'voilier', hull: '#5d3a1d', deck: '#8b5a2b', sail: '#f7c6d9', cargo: '🍫' },
  'Le camion de livraison': { body: 'bateau', boat: 'voilier', hull: '#d64933', deck: '#f2c14e', sail: '#f2c14e', cargo: '📦', fx: 'fumee' },
  // musicien
  "L'averse": { body: 'nuage', tint: 0x6f7c8c, fx: 'pluie' },
  'Le groupe des Tornades': { body: 'tornade' },
  // pêcheur
  'La tempête': { body: 'nuage', tint: 0x3f4856, fx: 'orage' },
  'La marée montante': { body: 'vague', tint: 0xd8f1ff, foam: 0xffffff },
  // pompier
  'Le feu de forêt': { body: 'ciel', color: 0xff5a36, fx: 'braises' },
  "Le feu d'artifice": { body: 'ciel', color: 0x1b1f5e, night: true, fx: 'artifice' },
  // styliste
  'Le concert de ce soir': { body: 'ciel', color: 0xff5fc8 },
  'La styliste rivale': { body: 'bateau', boat: 'hors-bord', hull: '#ff7aa2', deck: '#fff0f5', sail: '#ffffff', cargo: '👗', fx: 'sillage' },
  // vétérinaire
  'La nuit': { body: 'ciel', color: 0x16224a, night: true },
  'La rivière en crue': { body: 'vague', tint: 0xb08a5c, foam: 0xe8d3b0 },
};

/** Les noms habillés (pour la galerie de vérification). */
export const SKIN_NAMES = Object.keys(SKINS);

/** Habillage d'après l'icône seule : pour un poursuivant qui n'est pas (encore) dans la table. */
function fromIcon(icone: string): ChaserSkin {
  if (['🌫️', '☁️'].includes(icone)) return { body: 'brume', tint: icone === '☁️' ? 0x6b7787 : 0xdfe6ee };
  if (['🌙', '🌕'].includes(icone)) return { body: 'ciel', color: 0x16224a, night: true };
  if (['🌅', '🔥', '🎆', '⏰', '💒', '🎤'].includes(icone)) return { body: 'ciel', color: icone === '🌅' ? 0xffa24d : 0xffc163 };
  if (['⛈️', '🌨️', '🌧️', '🌪️', '👾', '🐦'].includes(icone)) return { body: 'nuage', tint: 0x5f6b7a, fx: 'pluie' };
  if (icone === '🌊') return { body: 'vague', tint: 0xd8f1ff, foam: 0xffffff };
  if (icone === '🦈') return { body: 'aileron', count: 1 };
  return { body: 'bateau', boat: 'voilier', hull: '#37474f', deck: '#607d8b', sail: '#e5484d', cargo: icone };
}

export function chaserSkin(rival: { nom: string; icone: string }): ChaserSkin {
  return SKINS[rival.nom] ?? fromIcon(rival.icone);
}

/** Comment le poursuivant met la pression, d'après son habillage. */
export function behaviorOf(skin: ChaserSkin | null): ChaserBehavior {
  if (!skin) return 'calme';
  if (skin.body === 'bateau') return 'rival';
  if (skin.body === 'ciel') return 'echeance';
  if (skin.body === 'brume') return 'brume';
  return 'menace';
}
