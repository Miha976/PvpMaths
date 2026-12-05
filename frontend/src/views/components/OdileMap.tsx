import type { EnigmaMap, Metier } from '../../models/types';

const INK = '#1D2B53';
const PAPER = '#f6ecd2';

/** Contour d'île tracé à la main : un cercle un peu bosselé, toujours le même pour la même île. */
function blob(cx: number, cy: number, r: number, seed: number): string {
  const n = 11;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const k = 0.82 + 0.18 * Math.abs(Math.sin(seed * 12.9898 + i * 78.233));
    return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k];
  });
  // courbe lissée qui passe par le milieu de chaque segment
  const mid = (p: number[], q: number[]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const start = mid(pts[n - 1], pts[0]);
  let d = `M${start[0].toFixed(0)} ${start[1].toFixed(0)}`;
  pts.forEach((p, i) => {
    const m = mid(p, pts[(i + 1) % n]);
    d += ` Q${p[0].toFixed(0)} ${p[1].toFixed(0)} ${m[0].toFixed(0)} ${m[1].toFixed(0)}`;
  });
  return `${d}Z`;
}

/**
 * La carte de l'Île Oubliée, dessinée par Odile Brouillon : l'archipel en vrai, découpé en cases.
 * Chaque bouteille résolue en rapporte une ; les autres restent des trous dans le parchemin.
 * La case où se cache l'Île Oubliée est la dernière qu'on trouve.
 */
export function OdileMap({ data, metiers }: { data: EnigmaMap; metiers: Metier[] }) {
  const { cols, rows, monde, ile } = data.carte;
  const [W, H] = monde;
  const cw = W / cols;
  const ch = H / rows;
  const found = new Set(data.fragments.pieces);
  const complete = found.size >= cols * rows;
  const label = complete
    ? 'La carte d’Odile est complète : l’archipel, et au nord-est du phare de l’Île Néon, l’Île Oubliée dans son brouillard.'
    : `La carte d’Odile : ${found.size} case${found.size > 1 ? 's' : ''} sur ${cols * rows}.`;

  return (
    <svg viewBox={`-40 -40 ${W + 80} ${H + 80}`} className="w-full rounded-lg" role="img" aria-label={label}>
      <defs>
        <radialGradient id="odile-fog">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <pattern id="odile-waves" width="220" height="120" patternUnits="userSpaceOnUse">
          <path d="M20 60 q25 -18 50 0 t50 0" fill="none" stroke={INK} strokeOpacity="0.18" strokeWidth="7" strokeLinecap="round" />
        </pattern>
        <pattern id="odile-hatch" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="60" stroke="#a0855a" strokeOpacity="0.35" strokeWidth="10" />
        </pattern>
      </defs>

      {/* le parchemin et la mer */}
      <rect x={-40} y={-40} width={W + 80} height={H + 80} rx={60} fill={PAPER} />
      <rect x={0} y={0} width={W} height={H} fill="url(#odile-waves)" />

      {/* les îles de l'archipel */}
      {metiers.map((m, i) => (
        <g key={m.key}>
          <path d={blob(m.ile.x, m.ile.y, 200, i + 1)} fill="#e8d39a" stroke={INK} strokeWidth="12" strokeLinejoin="round" />
          <text x={m.ile.x} y={m.ile.y + 60} fontSize="170" textAnchor="middle">{m.icone}</text>
          <text x={m.ile.x} y={m.ile.y + 310} fontSize="105" fontWeight="700" fontStyle="italic" textAnchor="middle" fill={INK}>{m.ile.nom.replace(/^Île (des |de la |du |de l’|d’)?/, '')}</text>
        </g>
      ))}

      {/* l'Île Oubliée, dans son brouillard : rien ne dépasse de sa case, pour ne rien dévoiler avant */}
      <clipPath id="odile-ile-case">
        <rect x={Math.floor(ile.x / cw) * cw} y={Math.floor(ile.y / ch) * ch} width={cw} height={ch} />
      </clipPath>
      <g clipPath="url(#odile-ile-case)">
        <circle cx={ile.x} cy={ile.y} r={280} fill="url(#odile-fog)" />
        <path d={blob(ile.x, ile.y, 140, 99)} fill="#d9e3c8" stroke={INK} strokeWidth="10" strokeDasharray="36 22" />
        {/* la tour blanche, et la croix d'Odile */}
        <rect x={ile.x + 35} y={ile.y - 130} width={44} height={120} fill="#fff" stroke={INK} strokeWidth="9" />
        <path d={`M${ile.x - 110} ${ile.y - 40} l110 110 m0 -110 l-110 110`} stroke="#c0392b" strokeWidth="30" strokeLinecap="round" />
      </g>

      {/* la rose des vents d'Odile */}
      <g transform={`translate(${W - 260} ${H - 260})`} stroke={INK} strokeWidth="7" fill="none">
        <path d="M0 -150 L30 0 L0 150 L-30 0 Z M-150 0 L0 30 L150 0 L0 -30 Z" fill="#fff" />
        <text x={0} y={-170} fontSize="80" fontWeight="800" textAnchor="middle" fill={INK} stroke="none">N</text>
      </g>

      {/* les trous du parchemin : les cases pas encore trouvées */}
      {Array.from({ length: cols * rows }, (_, i) => {
        const x = (i % cols) * cw;
        const y = Math.floor(i / cols) * ch;
        return found.has(i + 1) ? (
          !complete && <rect key={i} x={x} y={y} width={cw} height={ch} fill="none" stroke="#a0855a" strokeWidth="6" strokeDasharray="24 16" />
        ) : (
          <g key={i}>
            <rect x={x} y={y} width={cw} height={ch} fill="#eadbb4" />
            <rect x={x} y={y} width={cw} height={ch} fill="url(#odile-hatch)" stroke="#a0855a" strokeWidth="8" strokeDasharray="24 16" />
            <text x={x + cw / 2} y={y + ch / 2 + 60} fontSize="170" fontWeight="800" textAnchor="middle" fill="#a0855a" fillOpacity="0.55">?</text>
          </g>
        );
      })}
      <rect x={-40} y={-40} width={W + 80} height={H + 80} rx={60} fill="none" stroke={INK} strokeOpacity="0.5" strokeWidth="14" />
    </svg>
  );
}
