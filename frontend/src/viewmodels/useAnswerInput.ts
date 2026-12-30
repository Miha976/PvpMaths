import { useCallback, useEffect, useRef, useState } from 'react';

export type Key = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'back' | 'enter' | ExtraKey;
/** Touche en plus selon la question : « / » pour une fraction (3/4), « h » pour une durée (1 h 30), « ± » pour un nombre négatif. */
export type ExtraKey = '/' | 'h' | '±';
const MAX_LEN = 10;

/**
 * Saisie numérique : pavé tactile à l'écran + clavier physique (ordinateur).
 * `enabled` coupe l'écoute pendant la correction ; `extra` autorise « / » ou « h ».
 */
export function useAnswerInput(onSubmit: (value: string) => void, enabled: boolean, extra: ExtraKey | null = null) {
  const [value, setValue] = useState('');
  const submitRef = useRef(onSubmit);
  submitRef.current = onSubmit;
  const valueRef = useRef(value);
  valueRef.current = value;
  const extraRef = useRef(extra);
  extraRef.current = extra;

  const press = useCallback((key: Key) => {
    if (key === 'enter') {
      const v = valueRef.current;
      if (v && v !== ',' && v !== '-' && !v.endsWith('/')) submitRef.current(v);
      return;
    }
    setValue((v) => {
      if (key === 'back') return v.slice(0, -1);
      if (key === '±') return extraRef.current === '±' ? (v.startsWith('-') ? v.slice(1) : '-' + v) : v;
      if (v.length >= MAX_LEN) return v;
      const separated = /[,/h]/.test(v);
      if (key === '/' || key === 'h') return key === extraRef.current && v && !separated ? v + key : v;
      if (key === ',') return separated ? v : (v || '0') + ',';
      if (/h\d\d$/.test(v)) return v; // 1h30 : deux chiffres pour les minutes
      if (v === '0') return key;
      if (v === '-0') return '-' + key;
      return v + key;
    });
  }, []);

  const clear = useCallback(() => setValue(''), []);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) press(e.key as Key);
      else if (e.key === ',' || e.key === '.') press(',');
      else if ((e.key === '/' || e.key.toLowerCase() === 'h') && extraRef.current) press(e.key.toLowerCase() as ExtraKey);
      else if (e.key === '-' && extraRef.current === '±') press('±');
      else if (e.key === 'Backspace') press('back');
      else if (e.key === 'Enter') press('enter');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, press]);

  return { value, press, clear };
}
