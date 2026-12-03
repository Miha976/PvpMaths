import type { Boat, Decor, Poursuivant, RaceState } from '../../models/types';

/**
 * Traversée du lac, vue depuis l'avant du bateau (2,5D en SVG, sans bibliothèque).
 * - à l'horizon : la rive d'arrivée (drapeau, ou usine selon le décor) ;
 * - sur l'eau : une porte de bouées par question, qui se rapproche à chaque réponse ;
 * - en bas : la proue du bateau actuel (barque, voilier, hors-bord), ou le quai avant l'embarquement ;
 * - en haut : le rétroviseur, où le poursuivant grossit quand il se rapproche.
 * Purement visuel : tout l'état vient du serveur (`race`). Les animations se coupent si
 * l'appareil demande moins de mouvements (voir `.lake` dans les styles).
 */
const W = 400;
const H = 225;
const HORIZON = 92;

/** Perspective : une bouée à `d` questions devant nous. d = 0 : on vient de la passer. */
function project(d: number) {
  const t = 1 / (1 + 0.75 * Math.max(d, 0));
  return { y: HORIZON + (H + 30 - HORIZON) * t, scale: 1.7 * t, spread: 150 * t };
}

const SPEED_S: Record<Boat, number> = { barque: 2.4, voilier: 1.4, 'hors-bord': 0.7 };

export function LakeScene({ race, decor, rival, compact = false }: { race: RaceState; decor: Decor; rival: Poursuivant; compact?: boolean }) {
  const caught = race.phase === 'relance';
  const arrived = race.phase === 'arrivee';
  const closeness = 1 - Math.min(race.gap, race.maxGap) / race.maxGap; // 0 : loin, 1 : collé
  const waveSpeed = race.boat ? SPEED_S[race.boat] : 4;
  const gates = Array.from({ length: race.length }, (_, i) => i + 1);

  return (
    <div className={`lake ${caught ? 'is-caught' : ''} ${compact ? 'is-compact' : ''}`} style={{ ['--wave-speed' as string]: `${waveSpeed}s` }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" role="img" aria-label={sceneLabel(race, rival)}>
        <defs>
          <linearGradient id="lake-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={caught ? '#9DA9C9' : '#8EC5FF'} />
            <stop offset="1" stopColor={caught ? '#D6DCEB' : '#E3F1FF'} />
          </linearGradient>
          <linearGradient id="lake-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7DB8FF" />
            <stop offset="1" stopColor="#2F6BFF" />
          </linearGradient>
        </defs>

        {/* ciel */}
        <rect width={W} height={HORIZON + 2} fill="url(#lake-sky)" />
        <circle cx="338" cy="30" r="13" fill="#FFD23F" opacity={caught ? 0.4 : 1} />
        <g className="lake-clouds" fill="#fff" opacity="0.9">
          <ellipse cx="70" cy="28" rx="26" ry="8" />
          <ellipse cx="88" cy="22" rx="16" ry="8" />
          <ellipse cx="250" cy="44" rx="22" ry="6" />
        </g>

        {/* rive d'arrivée */}
        <path d={`M0 ${HORIZON} Q60 70 130 84 T260 80 T400 86 V${HORIZON + 2} H0 Z`} fill="#6DBB74" stroke="#1D2B53" strokeWidth="1.5" />
        <Destination decor={decor} near={arrived} />

        {/* eau */}
        <rect y={HORIZON} width={W} height={H - HORIZON} fill="url(#lake-water)" />
        <g className="lake-waves" stroke="#fff" strokeLinecap="round" opacity="0.55">
          {WAVES.map(([x, y, w], i) => (
            <line key={i} x1={x} y1={y} x2={x + w} y2={y} strokeWidth={1 + (y - HORIZON) / 45} />
          ))}
        </g>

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
          <rect x="150" y="5" width="100" height="36" rx="12" fill="#D7EAFF" stroke={caught ? '#E5484D' : '#1D2B53'} strokeWidth="3" />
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

// vaguelettes : plus longues et plus épaisses au premier plan
const WAVES: [number, number, number][] = [
  [40, 100, 14], [150, 98, 10], [300, 101, 16], [90, 110, 18], [240, 108, 14], [350, 114, 20],
  [20, 124, 24], [180, 122, 20], [290, 130, 26], [70, 142, 30], [210, 146, 24], [340, 152, 34],
  [10, 166, 38], [140, 172, 36], [260, 178, 40], [60, 196, 48], [320, 204, 52], [180, 214, 44],
];

function Buoy({ x, y, scale, color, label }: { x: number; y: number; scale: number; color: string; label?: string }) {
  return (
    <g style={{ transform: `translate(${x}px, ${y}px) scale(${scale})` }} className="lake-buoy">
      <ellipse cx="0" cy="2" rx="9" ry="3" fill="#1D2B53" opacity="0.25" />
      <path d="M-7 0 Q-7 -14 0 -16 Q7 -14 7 0 Z" fill={color} stroke="#1D2B53" strokeWidth="1.5" />
      <rect x="-7" y="-8" width="14" height="3" fill="#fff" />
      {label && (
        <g>
          <line x1="0" y1="-16" x2="0" y2="-28" stroke="#1D2B53" strokeWidth="1.5" />
          <rect x="0" y="-30" width="13" height="10" rx="2" fill="#FFD23F" stroke="#1D2B53" strokeWidth="1" />
          <text x="6.5" y="-22.5" fontSize="8" fontWeight="700" textAnchor="middle" fill="#1D2B53">
            {label}
          </text>
        </g>
      )}
    </g>
  );
}

function Destination({ decor, near }: { decor: Decor; near: boolean }) {
  const s = near ? 1.8 : 1;
  return (
    <g className="lake-destination" style={{ transform: `translate(200px, ${HORIZON - 4}px) scale(${s})` }}>
      {decor === 'usine' ? (
        <g stroke="#1D2B53" strokeWidth="1.2">
          <rect x="-22" y="-14" width="44" height="14" fill="#C9D3E8" />
          <path d="M-22 -14 L-14 -20 L-14 -14 L-6 -20 L-6 -14 L2 -20 L2 -14" fill="#C9D3E8" />
          <rect x="10" y="-30" width="6" height="16" fill="#8B98BC" />
          <circle cx="15" cy="-35" r="4" fill="#fff" stroke="none" opacity="0.8" />
        </g>
      ) : (
        <g stroke="#1D2B53" strokeWidth="1.2">
          <rect x="-12" y="-12" width="24" height="12" fill="#FFF1B8" />
          <path d="M-14 -12 L0 -21 L14 -12 Z" fill="#E5484D" />
          <line x1="16" y1="0" x2="16" y2="-26" />
          <path d="M16 -26 L28 -22 L16 -18 Z" fill="#FFD23F" />
        </g>
      )}
    </g>
  );
}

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
        <path d="M118 228 Q150 196 200 172 Q250 196 282 228 Z" fill={hull} stroke="#1D2B53" strokeWidth="3" />
        <path d="M140 228 Q165 204 200 186 Q235 204 260 228 Z" fill={deck} stroke="#1D2B53" strokeWidth="2" />
        {boat === 'barque' && (
          <g stroke="#1D2B53" strokeWidth="3" strokeLinecap="round">
            <line x1="128" y1="214" x2="72" y2="190" />
            <line x1="272" y1="214" x2="328" y2="190" />
            <ellipse cx="68" cy="188" rx="9" ry="4" fill="#D9A066" strokeWidth="2" />
            <ellipse cx="332" cy="188" rx="9" ry="4" fill="#D9A066" strokeWidth="2" />
          </g>
        )}
        {boat === 'voilier' && (
          <g stroke="#1D2B53" strokeWidth="2.5">
            <line x1="200" y1="226" x2="200" y2="120" strokeWidth="4" />
            <path d="M196 124 Q150 170 120 208 L196 208 Z" fill="#FFFFFF" />
          </g>
        )}
        {boat === 'hors-bord' && (
          <path d="M160 226 Q170 206 200 200 Q230 206 240 226 Z" fill="#BFE0FF" stroke="#1D2B53" strokeWidth="2" opacity="0.9" />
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
      <rect x="0" y="206" width={W} height="22" fill="#D9A066" stroke="#1D2B53" strokeWidth="2" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1={i * 34 + 12} y1="206" x2={i * 34 + 12} y2="228" stroke="#B9773A" strokeWidth="2" />
      ))}
    </g>
  );
}
