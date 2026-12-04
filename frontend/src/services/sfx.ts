import { storage } from './storage';

/**
 * Petits sons du jeu, synthétisés avec Web Audio : aucun fichier à télécharger.
 * Doux et courts (une cloche au ponton, un carillon quand une île sort du brouillard).
 * Le choix « sons coupés » est retenu sur l'appareil.
 */
export type Sound = 'dock' | 'discover' | 'locked' | 'meet';

/** Notes : [fréquence en Hz, départ en s, durée en s]. */
const SOUNDS: Record<Sound, { wave: OscillatorType; notes: [number, number, number][]; volume: number }> = {
  // cloche du ponton : deux notes qui résonnent
  dock: { wave: 'sine', notes: [[784, 0, 0.9], [1175, 0.12, 1.1]], volume: 0.16 },
  // carillon qui monte : terre en vue !
  discover: { wave: 'triangle', notes: [[523, 0, 0.35], [659, 0.1, 0.35], [784, 0.2, 0.35], [1047, 0.3, 0.7]], volume: 0.13 },
  // deux notes graves qui descendent : pas encore
  locked: { wave: 'triangle', notes: [[330, 0, 0.25], [247, 0.14, 0.4]], volume: 0.14 },
  // bonjour d'un habitant
  meet: { wave: 'sine', notes: [[659, 0, 0.25], [880, 0.09, 0.4]], volume: 0.12 },
};

const KEY = 'sons';
let ctx: AudioContext | null = null;
let muted = false;
const listeners = new Set<(muted: boolean) => void>();
void storage.get(KEY).then((v) => {
  muted = v === 'off';
  listeners.forEach((f) => f(muted));
});

export const sfx = {
  get muted() {
    return muted;
  },
  setMuted(value: boolean) {
    muted = value;
    void storage.set(KEY, value ? 'off' : null);
    listeners.forEach((f) => f(muted));
  },
  subscribe(fn: (muted: boolean) => void): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  play(name: Sound) {
    if (muted || typeof window === 'undefined' || !('AudioContext' in window)) return;
    try {
      ctx ??= new AudioContext();
      if (ctx.state === 'suspended') void ctx.resume();
      const { wave, notes, volume } = SOUNDS[name];
      const t0 = ctx.currentTime + 0.02;
      for (const [freq, start, dur] of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, t0 + start);
        gain.gain.linearRampToValueAtTime(volume, t0 + start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0 + start);
        osc.stop(t0 + start + dur + 0.05);
      }
    } catch {
      /* pas de son sur cet appareil : tant pis */
    }
  },
};
