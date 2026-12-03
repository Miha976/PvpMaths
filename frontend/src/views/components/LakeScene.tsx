import type { CSSProperties, ReactNode } from 'react';
import type { Ambiance, Boat, Decor, Poursuivant, RaceState } from '../../models/types';

/**
 * Traversée du lac, vue depuis l'avant du bateau (2,5D en SVG, sans bibliothèque).
 * - le paysage (`decor`) va avec le métier : rives, objets, arrivée à l'horizon, objets qui flottent ;
 * - l'ambiance (`ambiance`) va avec l'histoire : ciel de jour, aube, soir, nuit étoilée ou orage ;
 * - sur l'eau : une porte de bouées par question, qui se rapproche à chaque réponse ;
 * - en bas : la proue du bateau actuel (barque, voilier, hors-bord), ou le quai avant l'embarquement ;
 * - en haut : le rétroviseur, où le poursuivant grossit quand il se rapproche.
 * Purement visuel : tout l'état vient du serveur (`race`). Les animations se coupent si
 * l'appareil demande moins de mouvements (voir `.lake` dans les styles).
 */
const W = 400;
const H = 225;
const HORIZON = 92;
const INK = '#1D2B53';

/** Perspective : une bouée à `d` questions devant nous. d = 0 : on vient de la passer. */
function project(d: number) {
  const t = 1 / (1 + 0.75 * Math.max(d, 0));
  return { y: HORIZON + (H + 30 - HORIZON) * t, scale: 1.7 * t, spread: 150 * t };
}

const SPEED_S: Record<Boat, number> = { barque: 2.4, voilier: 1.4, 'hors-bord': 0.7 };

export function LakeScene({ race, decor, ambiance = 'jour', rival, compact = false }: {
  race: RaceState; decor: Decor; ambiance?: Ambiance; rival: Poursuivant; compact?: boolean;
}) {
  const caught = race.phase === 'relance';
  const arrived = race.phase === 'arrivee';
  const closeness = 1 - Math.min(race.gap, race.maxGap) / race.maxGap; // 0 : loin, 1 : collé
  const waveSpeed = race.boat ? SPEED_S[race.boat] : 4;
  const gates = Array.from({ length: race.length }, (_, i) => i + 1);
  const scene = SCENES[decor] ?? SCENES.lac;
  const sky = SKIES[ambiance] ?? SKIES.jour;

  return (
    <div className={`lake ${caught ? 'is-caught' : ''} ${compact ? 'is-compact' : ''}`} style={{ ['--wave-speed' as string]: `${waveSpeed}s` }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" role="img" aria-label={sceneLabel(race, rival)}>
        <defs>
          <linearGradient id="lake-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={sky.top} />
            <stop offset="1" stopColor={sky.bottom} />
          </linearGradient>
          <linearGradient id="lake-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={scene.water[0]} />
            <stop offset="1" stopColor={scene.water[1]} />
          </linearGradient>
        </defs>

        {/* ciel */}
        <rect width={W} height={HORIZON + 2} fill="url(#lake-sky)" />
        <SkyDetails ambiance={ambiance} />
        {scene.backdrop}

        {/* rive d'arrivée, ses objets, et l'arrivée elle-même */}
        <path d={SHORE_PATH} fill={scene.shore} stroke={INK} strokeWidth="1.5" />
        {scene.props.map(([Prop, x, s], i) => (
          <g key={i} transform={`translate(${x} ${shoreY(x) + 1.5}) scale(${s})`}>
            <Prop />
          </g>
        ))}
        <Destination decor={decor} near={arrived} />

        {/* eau */}
        <rect y={HORIZON} width={W} height={H - HORIZON} fill="url(#lake-water)" />
        <g className="lake-waves" stroke="#fff" strokeLinecap="round" opacity="0.55">
          {WAVES.map(([x, y, w], i) => (
            <line key={i} x1={x} y1={y} x2={x + w} y2={y} strokeWidth={1 + (y - HORIZON) / 45} />
          ))}
        </g>

        {/* objets qui flottent et dérivent vers nous, plus vite quand le bateau va vite */}
        {scene.floaties.map((Floaty, i) => {
          const lane = DRIFT_LANES[i % DRIFT_LANES.length];
          return (
            <g
              key={i}
              className="lake-floaty"
              style={{
                ['--x0' as string]: `${lane.x0}px`, ['--x1' as string]: `${lane.x1}px`,
                animationDelay: `calc(var(--wave-speed) * ${-lane.delay})`,
                transform: `translate(${(lane.x0 + lane.x1) / 2}px, 150px) scale(0.9)`,
              } as CSSProperties}
            >
              <Floaty />
            </g>
          );
        })}

        {/* le voile de l'ambiance (lumière du soir, nuit, orage), puis la pluie par-dessus */}
        {sky.veil && <rect width={W} height={H} fill={sky.veil[0]} opacity={sky.veil[1]} pointerEvents="none" />}
        {caught && <rect width={W} height={HORIZON + 2} fill="#9DA9C9" opacity="0.45" />}
        {ambiance === 'orage' && <Rain />}

        {/* portes de bouées : une par question */}
        {gates.map((k) => {
          const d = k - race.position;
          const { y, scale, spread } = project(d);
          return (
            <g key={k} className="lake-gate" style={{ opacity: d <= 0 ? 0 : 1 }}>
              <Buoy x={200 - spread} y={y} scale={scale} color="#E5484D" />
              <Buoy x={200 + spread} y={y} scale={scale} color="#14A06A" label={String(k)} />
            </g>
          );
        })}

        {/* le poursuivant rattrape : il arrive le long du bateau */}
        {caught && (
          <text x="320" y="190" fontSize="54" className="lake-rival-side" textAnchor="middle">
            {rival.icone}
          </text>
        )}

        {race.boat ? <Bow boat={race.boat} /> : <Quay />}

        {/* rétroviseur */}
        <g className={caught ? 'lake-mirror-alert' : ''}>
          <rect x="150" y="5" width="100" height="36" rx="12" fill="#D7EAFF" stroke={caught ? '#E5484D' : INK} strokeWidth="3" />
          <rect x="153" y="26" width="94" height="12" rx="4" fill="#5FA2FF" />
          <text x="200" y={31 + 6 * closeness} fontSize={10 + 18 * closeness} textAnchor="middle" dominantBaseline="middle">
            {rival.icone}
          </text>
        </g>
      </svg>
    </div>
  );
}

function sceneLabel(race: RaceState, rival: Poursuivant): string {
  if (race.phase === 'arrivee') return 'Traversée terminée : tu as atteint l’autre rive.';
  const boat = race.boat ? `Tu es dans ${race.boat === 'barque' ? 'la barque' : race.boat === 'voilier' ? 'le voilier' : 'le hors-bord'}` : 'Tu es sur le quai';
  const ahead = race.phase === 'relance' ? `${rival.nom} te rattrape` : `${rival.nom} est à ${race.gap} longueur${race.gap > 1 ? 's' : ''} derrière toi`;
  return `${boat}, bouée ${race.position} sur ${race.length}. ${ahead}.`;
}

// --------------------------------------------------------------------------- //
// Rive : une courbe de Bézier, et la hauteur de la rive en chaque point (pour y poser les objets)
// --------------------------------------------------------------------------- //
const SHORE_PATH = `M0 ${HORIZON} Q60 70 130 84 T260 80 T400 86 V${HORIZON + 2} H0 Z`;
// les mêmes segments, avec les points de contrôle que le « T » calcule par symétrie
const SHORE_SEGMENTS: [number, number][][] = [
  [[0, HORIZON], [60, 70], [130, 84]],
  [[130, 84], [200, 98], [260, 80]],
  [[260, 80], [320, 62], [400, 86]],
];

function shoreY(x: number): number {
  const seg = SHORE_SEGMENTS.find((s) => x <= s[2][0]) ?? SHORE_SEGMENTS[SHORE_SEGMENTS.length - 1];
  const [p0, p1, p2] = seg;
  // on cherche t tel que x(t) = x, par dichotomie (x(t) croît avec t sur chaque segment)
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const t = (lo + hi) / 2;
    const xt = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0];
    if (xt < x) lo = t; else hi = t;
  }
  const t = (lo + hi) / 2;
  return (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1];
}

// --------------------------------------------------------------------------- //
// Ambiances : le ciel et la lumière
// --------------------------------------------------------------------------- //
interface Sky { top: string; bottom: string; veil?: [string, number] }

const SKIES: Record<Ambiance, Sky> = {
  jour: { top: '#8EC5FF', bottom: '#E3F1FF' },
  aube: { top: '#F7A8B8', bottom: '#FFE3B3', veil: ['#FF9F6B', 0.12] },
  soir: { top: '#5867C4', bottom: '#FFB07A', veil: ['#FF7A45', 0.16] },
  nuit: { top: '#0E1433', bottom: '#2E3A75', veil: ['#0B1030', 0.42] },
  orage: { top: '#4F5873', bottom: '#98A1B8', veil: ['#3A4257', 0.3] },
};

function SkyDetails({ ambiance }: { ambiance: Ambiance }) {
  if (ambiance === 'nuit') {
    return (
      <g>
        <g className="lake-stars" fill="#FFF7D6">
          {STARS.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}
        </g>
        <circle cx="338" cy="30" r="12" fill="#FFF2B3" />
        <circle cx="344" cy="26" r="11" fill="#0E1433" />
      </g>
    );
  }
  if (ambiance === 'orage') {
    return (
      <g>
        <g className="lake-clouds" fill="#6B7490">
          <ellipse cx="60" cy="26" rx="46" ry="14" />
          <ellipse cx="110" cy="20" rx="34" ry="14" />
          <ellipse cx="270" cy="30" rx="52" ry="15" />
          <ellipse cx="340" cy="22" rx="40" ry="13" />
        </g>
        <path className="lake-lightning" d="M300 40 L290 60 L298 60 L288 80" fill="none" stroke="#FFE066" strokeWidth="2.5" strokeLinejoin="round" />
      </g>
    );
  }
  const sun = ambiance === 'aube'
    ? <circle cx="330" cy="84" r="16" fill="#FFB347" />
    : ambiance === 'soir'
      ? <circle cx="62" cy="80" r="17" fill="#FF8A3D" />
      : <circle cx="338" cy="30" r="13" fill="#FFD23F" />;
  return (
    <g>
      {sun}
      <g className="lake-clouds" fill={ambiance === 'jour' ? '#fff' : '#FFE1C9'} opacity="0.9">
        <ellipse cx="70" cy="28" rx="26" ry="8" />
        <ellipse cx="88" cy="22" rx="16" ry="8" />
        <ellipse cx="250" cy="44" rx="22" ry="6" />
      </g>
    </g>
  );
}

const STARS: [number, number, number][] = [
  [20, 14, 1.2], [48, 40, 0.9], [80, 18, 1.4], [112, 50, 0.8], [130, 12, 1], [262, 16, 1.2], [280, 52, 0.9],
  [300, 30, 1], [372, 58, 1.3], [390, 14, 0.9], [230, 60, 0.8], [96, 70, 0.9], [20, 64, 1],
];

function Rain() {
  return (
    <g className="lake-rain" stroke="#DCE6FF" strokeWidth="1.2" strokeLinecap="round" opacity="0.6">
      {Array.from({ length: 26 }, (_, i) => {
        const x = (i * 53) % W;
        const y = (i * 37) % H;
        return <line key={i} x1={x} y1={y} x2={x - 5} y2={y + 14} />;
      })}
    </g>
  );
}

// --------------------------------------------------------------------------- //
// Paysages : rive, objets posés sur la rive, objets qui flottent
// --------------------------------------------------------------------------- //
type Prop = [() => ReactNode, number, number]; // dessin, abscisse, échelle

interface Scene {
  shore: string;
  water: [string, string];
  backdrop?: ReactNode;
  props: Prop[];
  floaties: (() => ReactNode)[];
}

const SCENES: Record<Decor, Scene> = {
  lac: {
    shore: '#6DBB74', water: ['#7DB8FF', '#2F6BFF'],
    props: [[Tree, 22, 1], [Tree, 44, 0.8], [House, 92, 0.9], [Tree, 290, 0.9], [House, 336, 1], [Tree, 376, 1.1]],
    floaties: [Duck, LilyPad, Duck, LilyPad],
  },
  usine: {
    shore: '#9DB08F', water: ['#86A9D6', '#3B5E9E'],
    props: [[Warehouse, 36, 1], [Chimney, 74, 1], [Tank, 104, 0.9], [Tank, 292, 1], [Warehouse, 340, 1.1], [Pylon, 384, 1]],
    floaties: [Crate, RingBuoy, Crate, RingBuoy],
  },
  ville: {
    shore: '#8FBF8A', water: ['#7FB3E8', '#2F62D6'],
    backdrop: <Skyline />,
    props: [[Building, 24, 1.2], [Building, 52, 0.9], [Tree, 96, 0.8], [Tree, 288, 0.8], [Building, 330, 1], [Building, 364, 1.3]],
    floaties: [Pedalo, Duck, RingBuoy, Duck],
  },
  chantier: {
    shore: '#C9B27A', water: ['#86B5E6', '#3567C9'],
    props: [[Crane, 64, 0.7], [Cone, 108, 1], [Bricks, 122, 1], [Scaffold, 296, 1], [Cone, 334, 1], [Tree, 372, 0.9]],
    floaties: [Plank, RingBuoy, Plank, Duck],
  },
  ferme: {
    shore: '#9CCB6A', water: ['#7EBBF2', '#2E70E0'],
    props: [[Field, 30, 1], [Haystack, 92, 1], [Tree, 116, 0.8], [Windmill, 292, 0.75], [Haystack, 330, 0.9], [Fence, 370, 1]],
    floaties: [Duck, LilyPad, Duck, Duck],
  },
  foret: {
    shore: '#4E9A5B', water: ['#6FB0D8', '#1F5FA8'],
    props: [[Pine, 12, 1.1], [Pine, 32, 0.9], [Pine, 54, 1.2], [Pine, 80, 0.8], [Pine, 110, 1], [Pine, 284, 1.1],
      [Pine, 306, 0.8], [Pine, 330, 1.2], [Pine, 356, 0.9], [Pine, 384, 1.1]],
    floaties: [Log, Leaf, LilyPad, Leaf],
  },
  port: {
    shore: '#E9D8A6', water: ['#6CB6E8', '#1E5BB8'],
    props: [[MooredBoat, 58, 1], [House, 100, 0.8], [Crates, 290, 1], [MooredBoat, 334, 1.1], [House, 372, 0.9]],
    backdrop: <Seagulls />,
    floaties: [RingBuoy, Gull, RingBuoy, Gull],
  },
  montagne: {
    shore: '#8DC08F', water: ['#6CC9D6', '#1F7FA8'],
    backdrop: <Mountains />,
    props: [[Pine, 30, 1], [Pine, 52, 1.2], [Pine, 80, 0.9], [Pine, 300, 1], [Pine, 330, 1.2], [Pine, 370, 0.9]],
    floaties: [IceFloe, Log, IceFloe, Leaf],
  },
  stade: {
    shore: '#6DBB74', water: ['#7DB8FF', '#2F6BFF'],
    props: [[Stand, 50, 1], [Floodlight, 108, 1], [Floodlight, 290, 1], [Stand, 340, 1], [Flag, 384, 1]],
    floaties: [LaneRope, RingBuoy, LaneRope, LaneRope],
  },
  observatoire: {
    shore: '#5E8E6A', water: ['#5E86C4', '#1C3F86'],
    backdrop: <Hills />,
    props: [[Pine, 22, 1], [Telescope, 70, 1], [Pine, 108, 0.8], [Dish, 300, 1], [Pine, 340, 1], [Pine, 372, 1.2]],
    floaties: [Sparkle, Sparkle, LilyPad, Sparkle],
  },
};

/** Trajectoires des objets flottants : de l'horizon vers le bas de l'écran, sur les côtés du chenal. */
const DRIFT_LANES = [
  { x0: 150, x1: 20, delay: 0 },
  { x0: 252, x1: 380, delay: 2.5 },
  { x0: 140, x1: -10, delay: 4.5 },
  { x0: 262, x1: 410, delay: 6.5 },
];

// --- objets de la rive (dessinés au-dessus de l'origine, posée sur la rive) ---
function Tree() {
  return (
    <g stroke={INK} strokeWidth="1">
      <rect x="-1.2" y="-6" width="2.4" height="6" fill="#8A5A2B" />
      <circle cx="0" cy="-10" r="6" fill="#3E9B57" />
    </g>
  );
}
function Pine() {
  return (
    <g stroke={INK} strokeWidth="0.9">
      <rect x="-1" y="-4" width="2" height="4" fill="#8A5A2B" />
      <path d="M0 -22 L7 -9 L-7 -9 Z M0 -16 L8 -4 L-8 -4 Z" fill="#2F7D4A" strokeLinejoin="round" />
    </g>
  );
}
function House() {
  return (
    <g stroke={INK} strokeWidth="1">
      <rect x="-7" y="-8" width="14" height="8" fill="#FFF1B8" />
      <path d="M-9 -8 L0 -15 L9 -8 Z" fill="#E5484D" />
    </g>
  );
}
function Building() {
  return (
    <g stroke={INK} strokeWidth="1">
      <rect x="-7" y="-26" width="14" height="26" fill="#C9D3E8" />
      {[-21, -15, -9].map((y) => (
        <g key={y} fill="#FFE066" stroke="none">
          <rect x="-4.5" y={y} width="3" height="3" />
          <rect x="1.5" y={y} width="3" height="3" />
        </g>
      ))}
    </g>
  );
}
function Warehouse() {
  return (
    <g stroke={INK} strokeWidth="1">
      <path d="M-14 0 V-10 L-7 -15 L0 -10 L7 -15 L14 -10 V0 Z" fill="#B7C2DA" />
      <rect x="-4" y="-6" width="8" height="6" fill="#8B98BC" />
    </g>
  );
}
function Chimney() {
  return (
    <g stroke={INK} strokeWidth="1">
      <rect x="-3" y="-28" width="6" height="28" fill="#A65A4A" />
      <circle className="lake-smoke" cx="2" cy="-33" r="4" fill="#fff" stroke="none" opacity="0.7" />
    </g>
  );
}
function Tank() {
  return (
    <g stroke={INK} strokeWidth="1">
      <rect x="-8" y="-12" width="16" height="12" rx="3" fill="#DDE3EF" />
      <line x1="-8" y1="-6" x2="8" y2="-6" />
    </g>
  );
}
function Pylon() {
  return <path d="M-5 0 L0 -26 L5 0 M-6 -18 H6 M-4 -10 H4" fill="none" stroke={INK} strokeWidth="1" />;
}
function Crane() {
  return (
    <g stroke={INK} strokeWidth="1" fill="none">
      <path d="M-2 0 V-34 M2 0 V-34 M-2 -6 L2 -12 M-2 -18 L2 -24 M-2 -30 L2 -34" stroke="#E0A400" strokeWidth="1.4" />
      <path d="M-10 -34 H30 M0 -34 L0 -40 L30 -34" stroke="#E0A400" strokeWidth="1.4" />
      <line x1="24" y1="-34" x2="24" y2="-20" strokeWidth="0.8" />
      <rect x="21" y="-20" width="6" height="4" fill="#E5484D" />
    </g>
  );
}
function Cone() {
  return <path d="M-3 0 L0 -7 L3 0 Z" fill="#FF8A3D" stroke={INK} strokeWidth="0.8" />;
}
function Bricks() {
  return (
    <g stroke={INK} strokeWidth="0.8" fill="#C8553D">
      <rect x="-6" y="-3" width="6" height="3" /><rect x="0" y="-3" width="6" height="3" /><rect x="-3" y="-6" width="6" height="3" />
    </g>
  );
}
function Scaffold() {
  return (
    <g stroke={INK} strokeWidth="1">
      <rect x="-10" y="-22" width="20" height="22" fill="#FFF1B8" />
      <path d="M-12 0 V-24 M12 0 V-24 M-12 -8 H12 M-12 -16 H12 M-12 -24 H12" stroke="#7A8299" fill="none" />
    </g>
  );
}
function Field() {
  return (
    <g stroke={INK} strokeWidth="0.8">
      <path d="M-26 0 L-18 -8 H26 L30 0 Z" fill="#E8C95A" />
      <path d="M-20 -2 H28 M-17 -5 H27" stroke="#B9952E" />
    </g>
  );
}
function Haystack() {
  return <path d="M-7 0 Q-7 -10 0 -10 Q7 -10 7 0 Z" fill="#F2C84B" stroke={INK} strokeWidth="1" />;
}
function Windmill() {
  return (
    <g stroke={INK} strokeWidth="1">
      <path d="M-4 0 L-2 -20 H2 L4 0 Z" fill="#FFF1B8" />
      <g className="lake-blades">
        <path d="M0 -20 L0 -34 M0 -20 L14 -20 M0 -20 L0 -6 M0 -20 L-14 -20" strokeWidth="2" stroke="#B9773A" />
      </g>
    </g>
  );
}
function Fence() {
  return <path d="M-12 0 V-6 M-6 0 V-6 M0 0 V-6 M6 0 V-6 M12 0 V-6 M-13 -4 H13" fill="none" stroke="#8A5A2B" strokeWidth="1.2" />;
}
function MooredBoat() {
  return (
    <g stroke={INK} strokeWidth="1">
      <path d="M-9 -2 H9 L6 2 H-6 Z" fill="#E5484D" />
      <line x1="0" y1="-2" x2="0" y2="-18" />
      <path d="M0 -17 L8 -4 H0 Z" fill="#fff" />
    </g>
  );
}
function Crates() {
  return (
    <g stroke={INK} strokeWidth="0.9" fill="#D9A066">
      <rect x="-9" y="-6" width="6" height="6" /><rect x="-3" y="-6" width="6" height="6" /><rect x="-6" y="-12" width="6" height="6" />
    </g>
  );
}
function Stand() {
  return (
    <g stroke={INK} strokeWidth="1">
      <path d="M-20 0 V-6 L-16 -6 V-10 L-12 -10 V-14 H12 V-10 H16 V-6 H20 V0 Z" fill="#C9D3E8" />
      <path d="M-18 -3 H18 M-14 -8 H14 M-10 -12 H10" stroke="#E5484D" strokeDasharray="1.5 1.5" />
    </g>
  );
}
function Floodlight() {
  return (
    <g stroke={INK} strokeWidth="1">
      <line x1="0" y1="0" x2="0" y2="-30" />
      <rect x="-5" y="-34" width="10" height="5" fill="#FFE066" />
    </g>
  );
}
function Flag() {
  return (
    <g stroke={INK} strokeWidth="1">
      <line x1="0" y1="0" x2="0" y2="-20" />
      <path d="M0 -20 L10 -17 L0 -14 Z" fill="#14A06A" />
    </g>
  );
}
function Telescope() {
  return (
    <g stroke={INK} strokeWidth="1">
      <path d="M-4 0 L0 -7 L4 0" fill="none" />
      <rect x="-2" y="-13" width="14" height="4" rx="1" fill="#C9D3E8" transform="rotate(-30 0 -9)" />
    </g>
  );
}
function Dish() {
  return (
    <g stroke={INK} strokeWidth="1">
      <line x1="0" y1="0" x2="0" y2="-8" />
      <path d="M-8 -14 Q0 -4 8 -14 Z" fill="#fff" />
    </g>
  );
}

// --- arrière-plans (derrière la rive) ---
function Skyline() {
  return (
    <g fill="#A9B6D6" opacity="0.8">
      <rect x="120" y="58" width="14" height="30" /><rect x="138" y="66" width="12" height="22" />
      <rect x="252" y="54" width="12" height="34" /><rect x="268" y="62" width="16" height="26" />
    </g>
  );
}
function Mountains() {
  return (
    <g stroke={INK} strokeWidth="1.2">
      <path d="M-10 92 L70 32 L130 80 L190 40 L260 88 Z" fill="#8E9CC2" />
      <path d="M210 92 L300 26 L410 92 Z" fill="#7D8BB4" />
      <path d="M58 41 L70 32 L82 41 L74 44 Z M180 47 L190 40 L200 47 L192 50 Z M286 36 L300 26 L314 36 L304 40 Z" fill="#fff" />
    </g>
  );
}
function Hills() {
  return <path d="M0 92 Q80 52 170 76 Q260 48 400 70 V92 Z" fill="#46705A" stroke={INK} strokeWidth="1" opacity="0.9" />;
}
function Seagulls() {
  return (
    <g fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" className="lake-clouds">
      <path d="M100 40 q4 -4 8 0 q4 -4 8 0" /><path d="M280 30 q3 -3 6 0 q3 -3 6 0" />
    </g>
  );
}

// --- objets qui flottent (centrés sur l'origine) ---
function Duck() {
  return (
    <g stroke={INK} strokeWidth="1">
      <ellipse cx="0" cy="0" rx="8" ry="4" fill="#FFD23F" />
      <circle cx="6" cy="-5" r="3.5" fill="#FFD23F" />
      <path d="M9 -5 L13 -4 L9 -3 Z" fill="#FF8A3D" />
    </g>
  );
}
function LilyPad() {
  return (
    <g stroke={INK} strokeWidth="0.8">
      <ellipse cx="0" cy="0" rx="9" ry="3.5" fill="#3E9B57" />
      <path d="M0 0 L9 -1 L9 1 Z" fill="#2F7D4A" stroke="none" />
      <circle cx="-3" cy="-1.5" r="2.2" fill="#F7A8B8" />
    </g>
  );
}
function Log() {
  return (
    <g stroke={INK} strokeWidth="1">
      <rect x="-12" y="-3" width="24" height="6" rx="3" fill="#8A5A2B" />
      <ellipse cx="12" cy="0" rx="2" ry="3" fill="#D9A066" />
    </g>
  );
}
function Leaf() {
  return <path d="M-6 0 Q0 -6 6 0 Q0 6 -6 0 Z" fill="#E59A3A" stroke={INK} strokeWidth="0.8" />;
}
function Crate() {
  return <rect x="-6" y="-6" width="12" height="9" fill="#D9A066" stroke={INK} strokeWidth="1" />;
}
function RingBuoy() {
  return (
    <g>
      <ellipse cx="0" cy="0" rx="8" ry="4" fill="none" stroke="#FF6B3D" strokeWidth="3" />
      <ellipse cx="0" cy="0" rx="8" ry="4" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="4 5" />
    </g>
  );
}
function Pedalo() {
  return (
    <g stroke={INK} strokeWidth="1">
      <path d="M-10 0 H10 L8 3 H-8 Z" fill="#fff" />
      <path d="M-6 0 V-6 H4 L6 0" fill="#3CC2C0" />
    </g>
  );
}
function Plank() {
  return <rect x="-12" y="-2" width="24" height="4" fill="#D9A066" stroke={INK} strokeWidth="0.8" />;
}
function Gull() {
  return (
    <g stroke={INK} strokeWidth="1">
      <ellipse cx="0" cy="0" rx="7" ry="3.5" fill="#fff" />
      <circle cx="6" cy="-3" r="2.5" fill="#fff" />
      <path d="M8 -3 L11 -2.5 L8 -2 Z" fill="#FFB347" />
    </g>
  );
}
function IceFloe() {
  return <path d="M-10 0 L-6 -3 L5 -3 L10 0 L4 2 L-6 2 Z" fill="#F2FBFF" stroke={INK} strokeWidth="0.8" />;
}
function LaneRope() {
  return (
    <g stroke={INK} strokeWidth="0.6">
      {[-12, -6, 0, 6, 12].map((x, i) => <circle key={x} cx={x} cy="0" r="2.4" fill={i % 2 ? '#fff' : '#E5484D'} />)}
    </g>
  );
}
function Sparkle() {
  return <path d="M0 -5 L1.2 -1.2 L5 0 L1.2 1.2 L0 5 L-1.2 1.2 L-5 0 L-1.2 -1.2 Z" fill="#FFF2B3" />;
}

// --------------------------------------------------------------------------- //
// Eau, bouées, arrivée, bateau
// --------------------------------------------------------------------------- //
// vaguelettes : plus longues et plus épaisses au premier plan
const WAVES: [number, number, number][] = [
  [40, 100, 14], [150, 98, 10], [300, 101, 16], [90, 110, 18], [240, 108, 14], [350, 114, 20],
  [20, 124, 24], [180, 122, 20], [290, 130, 26], [70, 142, 30], [210, 146, 24], [340, 152, 34],
  [10, 166, 38], [140, 172, 36], [260, 178, 40], [60, 196, 48], [320, 204, 52], [180, 214, 44],
];

function Buoy({ x, y, scale, color, label }: { x: number; y: number; scale: number; color: string; label?: string }) {
  return (
    <g style={{ transform: `translate(${x}px, ${y}px) scale(${scale})` }} className="lake-buoy">
      <ellipse cx="0" cy="2" rx="9" ry="3" fill={INK} opacity="0.25" />
      <path d="M-7 0 Q-7 -14 0 -16 Q7 -14 7 0 Z" fill={color} stroke={INK} strokeWidth="1.5" />
      <rect x="-7" y="-8" width="14" height="3" fill="#fff" />
      {label && (
        <g>
          <line x1="0" y1="-16" x2="0" y2="-28" stroke={INK} strokeWidth="1.5" />
          <rect x="0" y="-30" width="13" height="10" rx="2" fill="#FFD23F" stroke={INK} strokeWidth="1" />
          <text x="6.5" y="-22.5" fontSize="8" fontWeight="700" textAnchor="middle" fill={INK}>
            {label}
          </text>
        </g>
      )}
    </g>
  );
}

/** Ce qui attend à l'arrivée, au milieu de la rive : il grossit quand on accoste. */
function Destination({ decor, near }: { decor: Decor; near: boolean }) {
  const s = near ? 1.8 : 1;
  return (
    <g className="lake-destination" style={{ transform: `translate(200px, ${HORIZON - 4}px) scale(${s})` }}>
      <g stroke={INK} strokeWidth="1.2">{DESTINATIONS[decor] ?? DESTINATIONS.lac}</g>
    </g>
  );
}

const FLAG = (
  <>
    <line x1="16" y1="0" x2="16" y2="-26" />
    <path d="M16 -26 L28 -22 L16 -18 Z" fill="#FFD23F" />
  </>
);

const DESTINATIONS: Record<Decor, ReactNode> = {
  lac: (
    <>
      <rect x="-12" y="-12" width="24" height="12" fill="#FFF1B8" />
      <path d="M-14 -12 L0 -21 L14 -12 Z" fill="#E5484D" />
      {FLAG}
    </>
  ),
  usine: (
    <>
      <rect x="-22" y="-14" width="44" height="14" fill="#C9D3E8" />
      <path d="M-22 -14 L-14 -20 L-14 -14 L-6 -20 L-6 -14 L2 -20 L2 -14" fill="#C9D3E8" />
      <rect x="10" y="-30" width="6" height="16" fill="#8B98BC" />
      <circle className="lake-smoke" cx="15" cy="-35" r="4" fill="#fff" stroke="none" opacity="0.8" />
    </>
  ),
  ville: (
    <>
      <rect x="-16" y="-14" width="32" height="14" fill="#FFF1B8" />
      <path d="M-18 -14 L0 -22 L18 -14 Z" fill="#C9D3E8" />
      <path d="M-11 0 V-11 M-4 0 V-11 M4 0 V-11 M11 0 V-11" />
      <line x1="0" y1="-22" x2="0" y2="-30" />
      <path d="M0 -30 L9 -27 L0 -24 Z" fill="#2F6BFF" />
    </>
  ),
  chantier: (
    <>
      <rect x="-14" y="-12" width="28" height="12" fill="#FFF1B8" strokeDasharray="3 2" />
      <path d="M-16 -12 L0 -22 L16 -12" fill="none" stroke="#B9773A" strokeWidth="2" />
      <path d="M-8 0 V-12 M0 0 V-12 M8 0 V-12" stroke="#B9773A" />
      {FLAG}
    </>
  ),
  ferme: (
    <>
      <path d="M-14 0 V-12 L0 -22 L14 -12 V0 Z" fill="#D2463F" />
      <path d="M-5 0 V-9 H5 V0 M-5 -9 L5 0 M5 -9 L-5 0" fill="#fff" strokeWidth="1" />
      <rect x="16" y="-18" width="7" height="18" rx="3" fill="#C9D3E8" />
    </>
  ),
  foret: (
    <>
      <rect x="-13" y="-11" width="26" height="11" fill="#B9773A" />
      <path d="M-13 -7.5 H13 M-13 -4 H13" stroke="#8A5A2B" />
      <path d="M-16 -11 L0 -21 L16 -11 Z" fill="#3E7A4E" />
      {FLAG}
    </>
  ),
  port: (
    <>
      <path d="M-5 0 L-3.5 -26 H3.5 L5 0 Z" fill="#fff" />
      <path d="M-4.6 -8 H4.6 M-4.1 -16 H4.1" stroke="#E5484D" strokeWidth="3" />
      <rect x="-4" y="-31" width="8" height="5" fill="#FFE066" />
      <path d="M-5 -31 L0 -35 L5 -31 Z" fill="#E5484D" />
      <rect x="-24" y="-3" width="48" height="3" fill="#D9A066" />
    </>
  ),
  montagne: (
    <>
      <rect x="-11" y="-10" width="22" height="10" fill="#D9A066" />
      <path d="M-15 -9 L0 -21 L15 -9 Z" fill="#8A5A2B" />
      <path d="M-13 -10 L0 -20 L13 -10" fill="none" stroke="#fff" strokeWidth="2" />
      {FLAG}
    </>
  ),
  stade: (
    <>
      <path d="M-18 0 V-20 H18 V0" fill="none" strokeWidth="2.4" />
      <rect x="-18" y="-24" width="36" height="7" fill="#fff" />
      <text x="0" y="-18.5" fontSize="5.5" fontWeight="800" textAnchor="middle" fill={INK} stroke="none">ARRIVÉE</text>
      <path d="M-18 -2 H18" stroke="#fff" strokeWidth="2" strokeDasharray="3 3" />
    </>
  ),
  observatoire: (
    <>
      <rect x="-12" y="-9" width="24" height="9" fill="#E3ECFF" />
      <path d="M-12 -9 A12 12 0 0 1 12 -9 Z" fill="#C9D3E8" />
      <path d="M-1 -20 L3 -20 L3 -10 L-1 -10 Z" fill="#1D2B53" />
    </>
  ),
};

/** Proue du bateau, vue depuis le siège du pilote. */
function Bow({ boat }: { boat: Boat }) {
  const hull = boat === 'barque' ? '#B9773A' : boat === 'voilier' ? '#FFFFFF' : '#E5484D';
  const deck = boat === 'barque' ? '#D9A066' : boat === 'voilier' ? '#E3ECFF' : '#FFFFFF';
  // remontée et un peu réduite : le bas de la scène est en partie couvert par le panneau de la question
  return (
    <g transform="translate(20 -10) scale(0.9)">
      <g className="lake-bow" key={boat}>
        {/* écume : plus le bateau va vite, plus il y en a */}
        <g className="lake-spray" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity={boat === 'barque' ? 0.4 : 0.85}>
          <path d="M150 214 Q120 204 96 210" fill="none" />
          <path d="M250 214 Q280 204 304 210" fill="none" />
          {boat === 'hors-bord' && (
            <>
              <path d="M140 222 Q100 212 70 222" fill="none" />
              <path d="M260 222 Q300 212 330 222" fill="none" />
            </>
          )}
        </g>
        <path d="M118 228 Q150 196 200 172 Q250 196 282 228 Z" fill={hull} stroke={INK} strokeWidth="3" />
        <path d="M140 228 Q165 204 200 186 Q235 204 260 228 Z" fill={deck} stroke={INK} strokeWidth="2" />
        {boat === 'barque' && (
          <g stroke={INK} strokeWidth="3" strokeLinecap="round">
            <line x1="128" y1="214" x2="72" y2="190" />
            <line x1="272" y1="214" x2="328" y2="190" />
            <ellipse cx="68" cy="188" rx="9" ry="4" fill="#D9A066" strokeWidth="2" />
            <ellipse cx="332" cy="188" rx="9" ry="4" fill="#D9A066" strokeWidth="2" />
          </g>
        )}
        {boat === 'voilier' && (
          <g stroke={INK} strokeWidth="2.5">
            <line x1="200" y1="226" x2="200" y2="120" strokeWidth="4" />
            <path d="M196 124 Q150 170 120 208 L196 208 Z" fill="#FFFFFF" />
          </g>
        )}
        {boat === 'hors-bord' && (
          <path d="M160 226 Q170 206 200 200 Q230 206 240 226 Z" fill="#BFE0FF" stroke={INK} strokeWidth="2" opacity="0.9" />
        )}
      </g>
    </g>
  );
}

/** Avant l'embarquement : le quai et les trois bateaux qui attendent. */
function Quay() {
  return (
    <g>
      <text x="80" y="196" fontSize="26" textAnchor="middle">🛶</text>
      <text x="200" y="190" fontSize="30" textAnchor="middle">⛵</text>
      <text x="320" y="196" fontSize="30" textAnchor="middle">🚤</text>
      <rect x="0" y="206" width={W} height="22" fill="#D9A066" stroke={INK} strokeWidth="2" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1={i * 34 + 12} y1="206" x2={i * 34 + 12} y2="228" stroke="#B9773A" strokeWidth="2" />
      ))}
    </g>
  );
}
