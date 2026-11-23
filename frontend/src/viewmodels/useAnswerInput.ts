import { useCallback, useEffect, useRef, useState } from 'react';

export type Key = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'back' | 'enter';
const MAX_LEN = 10;

/**
 * Saisie numérique : pavé tactile à l'écran + clavier physique (ordinateur).
 * `enabled` coupe l'écoute pendant la correction.
 */
export function useAnswerInput(onSubmit: (value: string) => void, enabled: boolean) {
  const [value, setValue] = useState('');
  const submitRef = useRef(onSubmit);
  submitRef.current = onSubmit;
  const valueRef = useRef(value);
  valueRef.current = value;

  const press = useCallback((key: Key) => {
    if (key === 'enter') {
      if (valueRef.current && valueRef.current !== ',') submitRef.current(valueRef.current);
      return;
    }
    setValue((v) => {
      if (key === 'back') return v.slice(0, -1);
      if (v.length >= MAX_LEN) return v;
      if (key === ',') return v.includes(',') ? v : (v || '0') + ',';
      if (v === '0') return key;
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
