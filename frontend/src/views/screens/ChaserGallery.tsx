import { useParams } from 'react-router-dom';
import { SKIN_NAMES } from '../../game/chaserSkins';
import type { RaceState } from '../../models/types';
import { SeaRace } from '../components/SeaRace';

const ICONS: Record<string, string> = {
  "La grêle": "🌨️",
  "La nuée d'étourneaux": "🐦",
  "L'orage": "⛈️",
  "Le cabinet Béton & Cie": "🛥️",
  "Les nuages": "☁️",
  "Le lever de la Lune": "🌕",
  "Le lever du soleil": "🌅",
  "L'heure de la fête": "💒",
  "Le train de marchandises": "🚂",
  "Le train express": "🚄",
  "L'heure du repas": "⏰",
  "La tempête de neige": "🌨️",
  "Le studio Turbo-Code": "🚤",
  "Le virus Glouton": "👾",
  "L'équipe des Requins": "🦈",
  "Le club des Chamois": "🐐",
  "Le brouillard": "🌫️",
  "Les premiers randonneurs": "🥾",
  "La chocolaterie rivale": "🛥️",
  "Le camion de livraison": "🚚",
  "L'averse": "🌧️",
  "Le groupe des Tornades": "🌪️",
  "La tempête": "⛈️",
  "La marée montante": "🌊",
  "Le feu de forêt": "🔥",
  "Le feu d'artifice": "🎆",
  "Le concert de ce soir": "🎤",
  "La styliste rivale": "👠",
  "La nuit": "🌙",
  "La rivière en crue": "🌊",
};

/**
 * Développement seulement : chaque poursuivant habillé, un par page (`#/__poursuivants/3`),
 * à une bouée derrière le bateau. Sert à vérifier les habillages d'un coup d'œil.
 */
export function ChaserGallery() {
  const n = Number(useParams().n ?? 0) % SKIN_NAMES.length;
  const nom = SKIN_NAMES[n];
  const race: RaceState = {
    length: 5, position: 2, boat: 'voilier', gap: 1, maxGap: 4, phase: 'traversee',
    relanceLeft: 0, penalties: 0, stars: 0, events: [],
  };
  const island = {
    key: 'pecheur', nom: 'Île test', titre: '', icone: '🎣', biome: 'marees' as const, climat: 'soleil' as const,
    x: 0, y: 0, etoiles: 0, unlocked: true, stars: 0, maxStars: 0,
  };
  return (
    <div className="sea-stage">
      <SeaRace race={race} island={island} rival={{ nom, icone: ICONS[nom] ?? '❓' }} sceneKey={nom} label={nom} pressure={0.6} />
      <p className="absolute left-3 top-3 rounded-xl bg-white px-3 py-1 font-bold">{n} · {nom}</p>
    </div>
  );
}
