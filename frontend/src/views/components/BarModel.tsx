import type { CSSProperties, ReactNode } from 'react';
import type { Schema } from '../../models/types';

/**
 * Schéma en barres d'un problème (modélisation « à la Singapour ») :
 * - parties : une barre faite de morceaux, avec le tout au-dessus ;
 * - groupes : des morceaux égaux (au-delà de 10, on en dessine quelques-uns et « … ») ;
 * - fraction : la barre du tout coupée en parts égales, les parts demandées coloriées.
 *
 * La valeur cherchée est un « ? » surligné. Dans la correction (`solved`), elle est écrite à sa place.
 */
export function BarModel({ schema, unit, solved = false }: { schema: Schema; unit: string | null; solved?: boolean }) {
  const u = unit ? ` ${unit}` : '';
  // `key` : le champ du schéma affiché ; c'est lui qu'on surligne dans la correction s'il était cherché
  const show = (v: number | null, key: string, withUnit = true): ReactNode =>
    v === null ? <Unknown /> : solved && schema.ask === key ? <Found>{num(v)}{withUnit ? u : ''}</Found> : `${num(v)}${withUnit ? u : ''}`;

  return (
    <figure className="bar-model w-full" aria-label={describe(schema, unit)}>
      {schema.kind === 'parties' && <Parties schema={schema} show={show} />}
      {schema.kind === 'groupes' && <Groupes schema={schema} show={show} />}
      {schema.kind === 'fraction' && <FractionBar schema={schema} show={show} />}
    </figure>
  );
}

type Show = (v: number | null, key: string, withUnit?: boolean) => ReactNode;

function Parties({ schema, show }: { schema: Extract<Schema, { kind: 'parties' }>; show: Show }) {
  const known = schema.parts.filter((p): p is number => p !== null);
  const total = schema.total ?? known.reduce((a, b) => a + b, 0);
  const sizes = schema.parts.map((p) => Math.max(p ?? total - known.reduce((a, b) => a + b, 0), total * 0.14));
  return (
    <>
      <Brace>{show(schema.total, 'total')}</Brace>
      <div className="bar-row">
        {schema.parts.map((p, i) => (
          <Segment key={i} grow={sizes[i]} asked={p === null || schema.ask === `parts.${i}`}>{show(p, `parts.${i}`)}</Segment>
        ))}
      </div>
    </>
  );
}

function Groupes({ schema, show }: { schema: Extract<Schema, { kind: 'groupes' }>; show: Show }) {
  const n = schema.n;
  // trop de morceaux : les premiers, « … », puis le dernier
  const drawn = n === null ? 4 : n <= 10 ? n : 4;
  const many = n === null || n > 10;
  return (
    <>
      <Brace>{show(schema.total, 'total')}</Brace>
      <div className="bar-row">
        {Array.from({ length: drawn }).map((_, i) => (
          <Segment key={i} grow={1} asked={schema.ask === 'each'}>{i === 0 || !many ? show(schema.each, 'each') : null}</Segment>
        ))}
        {many && <span className="bar-dots" aria-hidden>…</span>}
        {many && <Segment grow={1} asked={schema.ask === 'each'} />}
      </div>
      <p className="bar-caption">
        {n === null ? <>combien de fois {show(schema.each, 'each')} ?</> : <>{show(n, 'n', false)} fois {show(schema.each, 'each')}</>}
      </p>
    </>
  );
}

function FractionBar({ schema, show }: { schema: Extract<Schema, { kind: 'fraction' }>; show: Show }) {
  const { num: f, den: d } = schema;
  const label = d === 100 ? `${f} %` : `${f}/${d}`;
  const cut = d <= 12; // sinon (pourcentages) deux morceaux à la bonne taille
  return (
    <>
      <Brace>{show(schema.total, 'total')}</Brace>
      <div className="bar-row">
        {cut
          ? Array.from({ length: d }).map((_, i) => <Segment key={i} grow={1} tone={i < f ? 'on' : 'off'} asked={false} />)
          : (
            <>
              <Segment grow={Math.max(f, 8)} tone="on" asked={false} />
              <Segment grow={Math.max(d - f, 8)} tone="off" asked={false} />
            </>
          )}
      </div>
      <div className="bar-row bar-under">
        <span style={{ flexGrow: Math.max(f, cut ? f : 8) }} className={schema.ask === 'part' ? 'is-asked' : ''}>
          {label} : {show(schema.part, 'part')}
        </span>
        <span style={{ flexGrow: Math.max(d - f, cut ? d - f : 8) }} className={schema.ask === 'rest' ? 'is-asked' : ''}>
          reste : {show(schema.rest, 'rest')}
        </span>
      </div>
    </>
  );
}

function Brace({ children }: { children: ReactNode }) {
  return (
    <div className="bar-brace">
      <span>{children}</span>
    </div>
  );
}

function Segment({ grow, asked, tone, children }: { grow: number; asked: boolean; tone?: 'on' | 'off'; children?: ReactNode }) {
  const style: CSSProperties = { flexGrow: grow, flexBasis: 0 };
  return <span className={`bar-seg ${asked ? 'is-asked' : ''} ${tone ? `is-${tone}` : ''}`} style={style}>{children}</span>;
}

const Unknown = () => <span className="bar-unknown">?</span>;
const Found = ({ children }: { children: ReactNode }) => <span className="marker marker-green font-extrabold">{children}</span>;

function num(v: number): string {
  return v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}

/** Le schéma en mots, pour les lecteurs d'écran. */
function describe(s: Schema, unit: string | null): string {
  const u = unit ? ` ${unit}` : '';
  const v = (x: number | null) => (x === null ? 'inconnu' : `${num(x)}${u}`);
  if (s.kind === 'parties') return `Schéma : un tout de ${v(s.total)}, fait de ${s.parts.map(v).join(' et ')}.`;
  if (s.kind === 'groupes') return `Schéma : ${s.n === null ? 'un nombre inconnu de' : s.n} morceaux de ${v(s.each)}, en tout ${v(s.total)}.`;
  return `Schéma : ${v(s.total)} coupé en ${s.den} parts ; les ${s.num}/${s.den} font ${v(s.part)}, il reste ${v(s.rest)}.`;
}
