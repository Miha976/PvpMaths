import { useEffect, useRef, useState } from 'react';
import type { GuideStep } from '../../models/types';
import { formatInput } from '../../models/catalog';
import { Keypad } from './Keypad';
import type { Key } from '../../viewmodels/useAnswerInput';

type Done = { given: string; ok: boolean };

/**
 * « On le fait ensemble ? » : le problème refait calcul par calcul.
 * Chaque étape a deux essais ; au second raté, on montre le résultat et on passe à la suivante.
 * Rien n'est noté : c'est une aide, pas une question de plus.
 */
export function Guided({ steps, onDone }: { steps: GuideStep[]; onDone: () => void }) {
  const calcs = steps.map((s, i) => (s.answer !== undefined ? i : -1)).filter((i) => i >= 0);
  const [done, setDone] = useState<Done[]>([]);
  const [value, setValue] = useState('');
  const [missed, setMissed] = useState(false);
  const current = calcs[done.length]; // indice (dans steps) de l'étape en cours, undefined à la fin
  const finished = current === undefined;
  const shownUpTo = finished ? steps.length : current + 1;
  // une aide, pas une note : la touche « ± » apparaît dès qu'une étape a un résultat négatif
  const negative = steps.some((s) => (s.answer ?? 0) < 0);

  const state = useRef({ value, missed, current });
  state.current = { value, missed, current };

  const press = (key: Key) => {
    if (finished) return;
    if (key === 'enter') return check();
    setValue((v) => {
      if (key === 'back') return v.slice(0, -1);
      if (key === ',') return v.includes(',') ? v : (v || '0') + ',';
      if (key === '±') return v.startsWith('-') ? v.slice(1) : '-' + v;
      if (key === '/' || key === 'h' || v.length >= 9) return v;
      if (v === '-0') return '-' + key;
      return v === '0' ? key : v + key;
    });
  };

  const check = () => {
    const { value: v, missed: m, current: c } = state.current;
    if (c === undefined || !v) return;
    const step = steps[c];
    const ok = Math.abs(Number(v.replace(',', '.')) - (step.answer ?? NaN)) < 1e-6;
    if (!ok && !m) {
      setMissed(true);
      setValue('');
      return;
    }
    setDone((d) => [...d, { given: v, ok }]);
    setValue('');
    setMissed(false);
  };

  // clavier : capté avant les raccourcis de l'écran (Entrée = étape suivante, pas question suivante)
  useEffect(() => {
    if (finished) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      let key: Key | null = null;
      if (/^[0-9]$/.test(e.key)) key = e.key as Key;
      else if (e.key === ',' || e.key === '.') key = ',';
      else if (e.key === '-' && negative) key = '±';
      else if (e.key === 'Backspace') key = 'back';
      else if (e.key === 'Enter') key = 'enter';
      if (!key) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      press(key);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  useEffect(() => {
    if (finished) onDone();
  }, [finished, onDone]);

  const num = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2 text-base leading-snug">
        {steps.slice(0, shownUpTo).map((s, i) => {
          if (s.answer === undefined) return <li key={i} className="text-ink-soft">{s.text}</li>;
          const k = calcs.indexOf(i);
          const d = done[k];
          const [before] = s.text.split(/\?$/);
          return (
            <li key={i} className={`guided-step ${d ? (d.ok ? 'is-ok' : 'is-shown') : 'is-current'}`}>
              {before}
              {d ? (
                <span className={`marker ${d.ok ? 'marker-green' : ''} font-bold`}>{num(s.answer)}{s.unit ? ` ${s.unit}` : ''}</span>
              ) : (
                <span className="guided-blank">{value ? formatInput(value) : '?'}</span>
              )}
              {!d && s.unit && <span className="font-bold text-ink-soft"> {s.unit}</span>}
              {d && !d.ok && <span className="ml-2 text-sm font-bold text-redpen">(tu avais écrit {formatInput(d.given)})</span>}
              {d?.ok && <span className="ml-1" aria-label="juste">✓</span>}
            </li>
          );
        })}
      </ol>
      {!finished && (
        <>
          <p className="text-sm font-bold text-ink-soft" role="status">
            {missed ? 'Pas tout à fait : essaie encore une fois.' : `Étape ${done.length + 1} sur ${calcs.length} : calcule le « ? ».`}
          </p>
          <Keypad onKey={press} allowComma extra={negative ? '±' : null} submitLabel="Vérifier" />
        </>
      )}
    </div>
  );
}
