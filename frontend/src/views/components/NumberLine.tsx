import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Visual } from '../../models/types';

type Droite = Extract<Visual, { kind: 'droite' }>;

const W = 640;
const PAD = 28;
const Y = 70;

/**
 * Droite graduée : l'enfant fait glisser le curseur (ou touche la droite, ou utilise les flèches du clavier)
 * jusqu'au trait voulu, puis valide. Seuls les nombres écrits sous la droite sont affichés :
 * la valeur du curseur n'est jamais montrée, sinon il suffirait de chercher le bon nombre.
 *
 * Après la réponse, la bonne position est marquée en vert (et celle de l'enfant en rouge s'il s'est trompé).
 */
export function NumberLine({ visual, onSubmit, disabled, answer }: {
  visual: Droite;
  onSubmit: (value: string) => void;
  disabled: boolean;
  /** Après la réponse : la bonne valeur. */
  answer?: number | null;
}) {
  const count = Math.round((visual.max - visual.min) / visual.step);
  const [index, setIndex] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const x = (i: number) => PAD + ((W - 2 * PAD) * i) / count;
  const valueAt = (i: number) => +(visual.min + i * visual.step).toFixed(6);
  const indexOf = (v: number) => Math.round((v - visual.min) / visual.step);
  const isMajor = (i: number) => visual.labels.some((l) => indexOf(l) === i);
  // un trait moyen au milieu de chaque dizaine de traits (comme sur une règle)
  const isMiddle = (i: number) => count % 10 === 0 && i % 5 === 0 && !isMajor(i);

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    const sx = ((e.clientX - box.left) / box.width) * W;
    setIndex(Math.max(0, Math.min(count, Math.round(((sx - PAD) / (W - 2 * PAD)) * count))));
  };

  const onKey = (e: KeyboardEvent) => {
    if (disabled) return;
    const moves: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
    if (e.key in moves) {
      e.preventDefault();
      setIndex((i) => Math.max(0, Math.min(count, (i ?? Math.floor(count / 2)) + moves[e.key])));
    } else if (e.key === 'Enter' && index !== null) {
      e.preventDefault();
      onSubmit(String(valueAt(index)));
    }
  };

  const label = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
  const done = answer !== undefined && answer !== null;
  const right = done ? indexOf(answer) : null;

  return (
    <div className="flex flex-col gap-3">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} 120`}
        className={`number-line w-full touch-none select-none ${disabled ? '' : 'cursor-pointer'}`}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Droite graduée : place le curseur avec les flèches"
        aria-valuemin={0}
        aria-valuemax={count}
        aria-valuenow={index ?? undefined}
        aria-valuetext={index === null ? 'curseur pas encore placé' : `trait ${index} sur ${count}`}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          if (disabled) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => dragging.current && !disabled && pick(e)}
        onPointerUp={() => (dragging.current = false)}
      >
        <line x1={PAD - 12} x2={W - PAD + 12} y1={Y} y2={Y} className="nl-axis" />
        {Array.from({ length: count + 1 }, (_, i) => {
          const h = isMajor(i) ? 16 : isMiddle(i) ? 11 : 7;
          return <line key={i} x1={x(i)} x2={x(i)} y1={Y - h} y2={Y + h} className={isMajor(i) ? 'nl-major' : 'nl-tick'} />;
        })}
        {visual.labels.map((l) => (
          <text key={l} x={x(indexOf(l))} y={Y + 42} textAnchor="middle" className="nl-label">{label(l)}</text>
        ))}
        {right !== null && right !== index && <Marker x={x(right)} tone="right" />}
        {index !== null && <Marker x={x(index)} tone={done ? (right === index ? 'right' : 'wrong') : 'pick'} />}
      </svg>
      {!disabled && (
        <button type="button" className="btn btn-primary w-full text-xl" disabled={index === null} onClick={() => index !== null && onSubmit(String(valueAt(index)))}>
          {index === null ? 'Touche la droite pour placer le curseur' : 'Valider'}
        </button>
      )}
    </div>
  );
}

function Marker({ x, tone }: { x: number; tone: 'pick' | 'right' | 'wrong' }) {
  return (
    <g className={`nl-marker is-${tone}`} transform={`translate(${x} 0)`}>
      <path d={`M0 ${Y - 4} L-11 ${Y - 26} L11 ${Y - 26} Z`} />
      <line x1={0} x2={0} y1={Y - 4} y2={Y + 10} />
    </g>
  );
}
