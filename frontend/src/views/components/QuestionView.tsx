import { THEMES } from '../../models/catalog';
import type { Question, Visual } from '../../models/types';
import { ReadAloud } from './ReadAloud';

const formatNumber = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });

function digitsOf(n: number): string[] {
  return n.toLocaleString('fr-FR', { useGrouping: false, maximumFractionDigits: 3 }).split('');
}

/** Opération posée en colonnes, chiffre par case, comme sur le cahier. */
function PosedOperation({ op, operands }: { op: string; operands: number[] }) {
  const rows = operands.map(digitsOf);
  // alignement des virgules : on complète avec des zéros, comme on l'apprend en classe
  const decOf = (r: string[]) => (r.includes(',') ? r.length - r.indexOf(',') - 1 : 0);
  const maxDec = Math.max(...rows.map(decOf));
  const padded = rows.map((r) => {
    const d = decOf(r);
    if (d === maxDec) return r;
    return [...r, ...(d === 0 ? [','] : []), ...Array(maxDec - d).fill('0')];
  });
  const width = Math.max(...padded.map((r) => r.length)) + 1;
  return (
    <div className="posed" style={{ gridTemplateColumns: `repeat(${width + 1}, auto)` }} aria-hidden>
      {padded.map((r, i) => {
        const cells = [i === padded.length - 1 ? op : '', ...Array(width - r.length).fill(''), ...r];
        return cells.map((c, j) => (
          <span key={`${i}-${j}`} className={`cell ${j === 0 ? 'op' : ''} ${i === padded.length - 1 ? 'rule' : ''}`}>
            {c}
          </span>
        ));
      })}
      {Array.from({ length: width + 1 }).map((_, j) => (
        <span key={`res-${j}`} className="cell" />
      ))}
    </div>
  );
}

function DivisionLayout({ dividend, divisor }: { dividend: number; divisor: number }) {
  return (
    <div className="flex items-start font-display text-3xl font-bold" aria-hidden>
      <span className="border-r-4 border-ink px-4 py-2 tracking-[0.3em]">{dividend}</span>
      <div className="flex flex-col">
        <span className="border-b-4 border-ink px-4 py-2">{divisor}</span>
        <span className="px-4 py-2 text-ink-faint">?</span>
      </div>
    </div>
  );
}

/** Une case de casse-tête : le nombre, « ? » pour la case demandée, vide pour une case cachée. */
function PuzzleCell({ value, asked }: { value: number | null; asked: boolean }) {
  return (
    <span className={`flex h-11 min-w-11 items-center justify-center rounded-lg border-[3px] px-1 font-display text-xl font-extrabold tabular-nums sm:h-12 sm:min-w-12 ${asked ? 'border-pen bg-marker-soft text-pen-dark' : value === null ? 'border-dashed border-ink-faint bg-white' : 'border-ink bg-white text-ink'}`}>
      {asked ? '?' : value === null ? '' : formatNumber(value)}
    </span>
  );
}

function PuzzleGrid({ cells, ask }: { cells: (number | null)[][]; ask: [number, number] }) {
  const label = cells.map((row) => row.map((v) => (v === null ? 'vide' : formatNumber(v))).join(', ')).join(' ; ');
  return (
    <div className="inline-grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, auto))` }} role="img" aria-label={`Carré : ${label}. La case ? est ligne ${ask[0] + 1}, colonne ${ask[1] + 1}.`}>
      {cells.flatMap((row, r) => row.map((v, c) => <PuzzleCell key={`${r}-${c}`} value={v} asked={r === ask[0] && c === ask[1]} />))}
    </div>
  );
}

function PuzzlePyramid({ rows, ask }: { rows: (number | null)[][]; ask: [number, number] }) {
  return (
    <div className="flex flex-col items-center gap-1.5" role="img" aria-label="Pyramide d'additions">
      {rows.map((row, r) => (
        <div key={r} className="flex gap-1.5">
          {row.map((v, c) => <PuzzleCell key={c} value={v} asked={r === ask[0] && c === ask[1]} />)}
        </div>
      ))}
    </div>
  );
}

function VisualView({ visual }: { visual: Exclude<Visual, { kind: 'droite' }> }) {
  if (visual.kind === 'grille') return <PuzzleGrid cells={visual.cells} ask={visual.ask} />;
  if (visual.kind === 'pyramide') return <PuzzlePyramid rows={visual.rows} ask={visual.ask} />;
  if (visual.kind === 'posed') return <PosedOperation op={visual.op} operands={visual.operands} />;
  if (visual.kind === 'division') return <DivisionLayout dividend={visual.dividend} divisor={visual.divisor} />;
  return (
    <span className="fraction text-4xl" aria-hidden>
      <span className="num">{visual.num}</span>
      <span className="bar" />
      <span className="den">{visual.den}</span>
    </span>
  );
}

/** Énoncé : les calculs courts en très grand et surlignés, les problèmes en texte lisible. */
export function QuestionView({ question, size = 'normal' }: { question: Question; size?: 'normal' | 'compact' | 'muted' }) {
  // énoncé en phrase (problème, consigne) ou calcul pur (affiché en grand)
  const isWordy = /[a-zà-ÿ]{3,}/i.test(question.prompt);
  // une question des îles se raconte sur une île précise : on l'affiche (« 🥖 Île Dorée »)
  const theme = question.ile ? { icon: question.ile.icone, label: question.ile.nom }
    : question.theme ? THEMES[question.theme] : null;
  // compact : téléphone, pour laisser la place au pavé ; muted : rappel discret pendant la correction
  // un long problème en compact : un cran plus petit, pour tenir au-dessus du pavé sans défiler
  const long = (question.prompt.length + (question.ask?.length ?? 0)) > 110;
  const wordy = {
    normal: 'text-xl font-bold text-ink sm:text-2xl',
    compact: long
      ? 'text-base font-bold text-ink sm:[@media(min-height:760px)]:text-lg'
      : 'text-lg font-bold text-ink sm:[@media(min-height:760px)]:text-xl',
    muted: 'text-base text-ink-soft',
  }[size];
  return (
    <div className={`flex flex-col items-center text-center ${size === 'normal' ? 'gap-5' : 'gap-3'}`}>
      {theme && size === 'normal' && (
        <span className="tag bg-marker-soft text-ink">
          <span aria-hidden>{theme.icon}</span> {theme.label}
        </span>
      )}
      {isWordy ? (
        <p className={`max-w-[34ch] font-body leading-snug ${wordy}`}>
          {question.prompt}
          {size !== 'muted' && <ReadAloud text={question.ask ? `${question.prompt} ${question.ask}` : question.prompt} />}
        </p>
      ) : (
        <p className={`font-display font-extrabold tabular-nums ${question.visual?.kind === 'posed' && size !== 'normal' ? 'whitespace-nowrap text-xl sm:text-3xl' : size === 'normal' ? 'text-4xl sm:text-5xl' : 'text-4xl sm:[@media(min-height:760px)]:text-5xl'}`}>
          <span className="marker">{question.prompt}</span>
          <span className="text-ink-faint"> = ?</span>
        </p>
      )}
      {question.ask && (
        <p className={`max-w-[34ch] font-display font-extrabold text-pen-dark ${size === 'muted' ? 'text-base' : size === 'compact' ? 'text-base sm:[@media(min-height:760px)]:text-lg' : 'text-lg sm:text-xl'}`}>
          {question.ask}
        </p>
      )}
      {question.visual && question.visual.kind !== 'droite' && <VisualView visual={question.visual} />}
    </div>
  );
}
