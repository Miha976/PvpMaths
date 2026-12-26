/**
 * Les illustrations du style « Lagon » : dessinées en SVG dans l'app (nettes à toutes les tailles, aucun fichier à charger).
 */

/** Une ligne de vagues, assez longue pour couvrir les écrans les plus larges. */
function vague(y: number, bas: number, amplitude = 8): string {
  let d = `M-1400 ${bas} L-1400 ${y}`;
  for (let x = -1400; x < 1800; x += 130) d += ` q32.5 ${-amplitude} 65 0 t65 0`;
  return `${d} L1900 ${bas}Z`;
}

/** Le paysage : ciel, mont Choungui, lagon et plage. Dessiné sur 390 × 390, il déborde sur les côtés pour remplir sa boîte. */
export function Paysage({ personnages = false, className = '' }: { personnages?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 390 390" preserveAspectRatio="xMidYMax meet" className={`overflow-visible ${className}`} aria-hidden>
      <circle cx="322" cy="136" r="38" fill="#FFD25A" />
      <path d="M-1400 244 L-1400 210 Q-700 150 -260 200 Q-110 160 0 206 Q50 170 96 184 Q150 154 190 190 Q250 168 300 188 Q350 170 420 194 Q700 140 1000 196 Q1400 160 1900 210 L1900 244Z" fill="#7CCBBE" />
      <g transform="translate(-22 -4)">
        <path d="M52 240 Q92 222 112 176 Q126 126 142 108 Q152 98 163 109 Q180 130 193 178 Q212 222 262 240Z" fill="#1E8A72" />
        <path d="M152 103 Q158 103 163 109 Q180 130 193 178 Q212 222 262 240 L176 240 Q178 180 152 103Z" fill="#146B5A" />
      </g>
      <path d={vague(232, 256, 7)} fill="#0F5B4E" />
      <rect x="-1400" y="242" width="3300" height="90" fill="#2CC4BE" />
      <path d={vague(256, 276, 6)} fill="#6FE0D2" />
      <path d={vague(300, 390, 9)} fill="#FFFFFF" opacity="0.7" />
      <path d={vague(308, 392, 9)} fill="#FFE4A0" />
      {personnages && (
        <>
          <g transform="translate(92 334) rotate(-8) scale(1.15)"><TortueDessin /></g>
          <g transform="translate(276 318) scale(1.08)"><MakiDebout /></g>
          <path d="M170 338 l5 -9 5 9 9 2 -7 6 2 9 -9 -4 -9 4 2 -9 -7 -6Z" fill="#F2553D" />
        </>
      )}
    </svg>
  );
}

/** Fond d'écran discret des parties : le paysage, éclairci pour que le texte reste lisible. */
export function FondLagon() {
  return <div className="fond-lagon" aria-hidden><Paysage /></div>;
}

function MakiTete() {
  return (
    <>
      <circle cx="-31" cy="-25" r="13" fill="#6B4226" /><circle cx="31" cy="-25" r="13" fill="#6B4226" /><circle cx="-31" cy="-25" r="7" fill="#D9A679" /><circle cx="31" cy="-25" r="7" fill="#D9A679" /><ellipse rx="41" ry="36" fill="#8A5632" /><ellipse cx="-28" cy="14" rx="14" ry="17" fill="#E2B98A" /><ellipse cx="28" cy="14" rx="14" ry="17" fill="#E2B98A" /><path d="M-21 -14 Q0 -30 21 -14 Q29 8 13 25 Q0 33 -13 25 Q-29 8 -21 -14Z" fill="#2B1A14" /><ellipse cx="-14" cy="-18" rx="10" ry="6" fill="#F0D2A8" transform="rotate(-18 -14 -18)" /><ellipse cx="14" cy="-18" rx="10" ry="6" fill="#F0D2A8" transform="rotate(18 14 -18)" /><circle cx="-13" cy="-3" r="9" fill="#FF9E1B" /><circle cx="13" cy="-3" r="9" fill="#FF9E1B" /><circle cx="-12" cy="-3" r="5" fill="#1A0F0B" /><circle cx="12" cy="-3" r="5" fill="#1A0F0B" /><circle cx="-10" cy="-5" r="1.8" fill="#FFFFFF" /><circle cx="14" cy="-5" r="1.8" fill="#FFFFFF" /><ellipse cy="11" rx="5.5" ry="3.8" fill="#8A5632" /><path d="M-8 18 Q0 25 8 18" stroke="#F0D2A8" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </>
  );
}

function MakiDebout() {
  return (
    <>
      <path d="M20 26 Q66 30 70 -10 Q72 -34 56 -36 Q60 -16 46 0 Q36 12 18 12Z" fill="#6B4226"  />
      <path d="M-26 34 Q-34 -26 0 -28 Q34 -26 26 34 Q0 44 -26 34Z" fill="#8A5632"  /><path d="M-14 32 Q-17 -14 0 -16 Q17 -14 14 32 Q0 37 -14 32Z" fill="#E2B98A" />
      <ellipse cx="-14" cy="38" rx="14" ry="7" fill="#6B4226"  /><ellipse cx="14" cy="38" rx="14" ry="7" fill="#6B4226"  />
      <g transform="translate(-54 -28) rotate(-14)"><g><path d="M-7 -58 L7 -58 L7 34 L0 52 L-7 34Z" fill="#FFD25A"  /><path d="M-7 34 L7 34 L0 52Z" fill="#F0D2A8"  /><path d="M-2.500 45.500 L2.500 45.500 L0 52Z" fill="#1D2B53" /><path d="M-7 -58 L7 -58 L7 -48 L-7 -48Z" fill="#8FA7B5"  /><path d="M-7 -70 Q0 -76 7 -70 L7 -58 L-7 -58Z" fill="#F2553D"  /></g></g><path d="M-20 -12 Q-44 -8 -50 -30" stroke="#6B4226" strokeWidth="11" strokeLinecap="round" fill="none" /><path d="M20 -10 Q36 0 34 16" stroke="#6B4226" strokeWidth="11" strokeLinecap="round" fill="none" />
      <g transform="translate(0 -52)"><MakiTete /></g>
    </>
  );
}

function TortueDessin() {
  return (
    <>
      <ellipse rx="21" ry="15" fill="#2F8F5B" /><path d="M-8 -9 L4 -10 L11 0 L4 10 L-8 9 L-14 0Z" fill="#8CCB6B" /><circle cx="28" cy="0" r="8" fill="#8CCB6B" /><circle cx="31" cy="-2" r="1.6" fill="#073B45" /><path d="M10 -12 Q24 -28 32 -22 Q22 -14 16 -9Z" fill="#8CCB6B" /><path d="M10 12 Q24 28 32 22 Q22 14 16 9Z" fill="#8CCB6B" /><path d="M-15 -8 L-26 -14 L-19 -3Z M-15 8 L-26 14 L-19 3Z" fill="#8CCB6B" />
    </>
  );
}

function RoussetteDessin() {
  return (
    <>
      <path d="M-10 -6 Q-40 -44 -84 -26 Q-72 -14 -74 4 Q-58 -4 -50 14 Q-38 2 -28 20 Q-20 8 -8 16Z" fill="#3A2436" /><path d="M10 -6 Q40 -44 84 -26 Q72 -14 74 4 Q58 -4 50 14 Q38 2 28 20 Q20 8 8 16Z" fill="#3A2436" /><ellipse cy="12" rx="17" ry="24" fill="#8A4B2A" /><path d="M-15 -26 L-14 -44 L-3 -32Z M15 -26 L14 -44 L3 -32Z" fill="#3A2436" /><circle cy="-20" r="17" fill="#8A4B2A" /><circle cx="-6.500" cy="-22" r="4" fill="#1A0F0B" /><circle cx="6.500" cy="-22" r="4" fill="#1A0F0B" /><circle cx="-5.500" cy="-23.500" r="1.300" fill="#FFFFFF" /><circle cx="7.500" cy="-23.500" r="1.300" fill="#FFFFFF" /><ellipse cy="-13" rx="4" ry="3" fill="#1A0F0B" />
    </>
  );
}

/** La tortue sur le sable : l'entraînement, à son rythme. */
export function IllustrationEntrainement({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 170 84" preserveAspectRatio="xMidYMax meet" className={`overflow-visible ${className}`} aria-hidden>
      <path d="M-340 62 Q-297 52 -255 62 T-170 62 T-85 62 T0 62 T85 62 T170 62 T255 62 T340 62 T510 62 L510 84 L-340 84Z" fill="#FFE4A0" />
      <g transform="translate(76 50) rotate(-6) scale(1.25)"><TortueDessin /></g>
    </svg>
  );
}

/** Le maki et la roussette : jouer à plusieurs. */
export function IllustrationPlusieurs({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 170 84" preserveAspectRatio="xMidYMax meet" className={`overflow-visible ${className}`} aria-hidden>
      <g transform="translate(42 52) scale(0.74)"><MakiTete /></g>
      <g transform="translate(124 52) scale(0.5)"><RoussetteDessin /></g>
    </svg>
  );
}

/** Le maki, mascotte de l'app. */
export function Maki({ className = '' }: { className?: string }) {
  return <svg viewBox="-50 -48 100 90" className={className} aria-hidden><MakiTete /></svg>;
}
