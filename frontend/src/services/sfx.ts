import { storage } from './storage';

/**
 * Petits sons du jeu, synthétisés avec Web Audio : aucun fichier à télécharger.
 * Doux et courts (une cloche au ponton, un carillon quand une île sort du brouillard).
 * Le choix « sons coupés » est retenu sur l'appareil.
 */
export type Sound =
  | 'dock' | 'discover' | 'locked' | 'meet' | 'wreck' | 'treasure'
  // course en mer
  | 'gate' | 'wrong' | 'boatUp' | 'boatDown' | 'closer' | 'caught' | 'escape' | 'arrival';

interface SoundDef {
  wave: OscillatorType;
  /** Notes : [fréquence en Hz, départ en s, durée en s]. */
  notes: [number, number, number][];
  volume: number;
  /** Souffle de bruit filtré (éclaboussure, vent, grondement) : [fréquence du filtre, départ, durée, volume]. */
  noise?: [number, number, number, number];
}

const SOUNDS: Record<Sound, SoundDef> = {
  // cloche du ponton : deux notes qui résonnent
  dock: { wave: 'sine', notes: [[784, 0, 0.9], [1175, 0.12, 1.1]], volume: 0.16 },
  // carillon qui monte : terre en vue !
  discover: { wave: 'triangle', notes: [[523, 0, 0.35], [659, 0.1, 0.35], [784, 0.2, 0.35], [1047, 0.3, 0.7]], volume: 0.13 },
  // deux notes graves qui descendent : pas encore
  locked: { wave: 'triangle', notes: [[330, 0, 0.25], [247, 0.14, 0.4]], volume: 0.14 },
  // une épave : glouglou grave qui remonte
  wreck: { wave: 'sine', notes: [[196, 0, 0.3], [247, 0.16, 0.3], [294, 0.32, 0.5]], volume: 0.13, noise: [320, 0, 0.6, 0.08] },
  // trésor renfloué : pièces qui tintent
  treasure: {
    wave: 'triangle',
    notes: [[1319, 0, 0.12], [1568, 0.08, 0.12], [1319, 0.16, 0.12], [1760, 0.24, 0.2], [2093, 0.36, 0.5]],
    volume: 0.1, noise: [2600, 0, 0.25, 0.05],
  },
  // bonjour d'un habitant
  meet: { wave: 'sine', notes: [[659, 0, 0.25], [880, 0.09, 0.4]], volume: 0.12 },

  // bonne réponse : le bateau passe la porte de bouées, petite gerbe d'eau et « ding »
  gate: { wave: 'sine', notes: [[988, 0.05, 0.3], [1319, 0.12, 0.45]], volume: 0.12, noise: [1400, 0, 0.3, 0.12] },
  // erreur : deux notes douces qui descendent (pas de son qui gronde : on ne punit pas)
  wrong: { wave: 'triangle', notes: [[294, 0, 0.22], [247, 0.12, 0.35]], volume: 0.12 },
  // meilleur bateau : un coup de vent dans les voiles et trois notes qui montent
  boatUp: { wave: 'triangle', notes: [[523, 0.05, 0.2], [659, 0.13, 0.2], [880, 0.21, 0.4]], volume: 0.12, noise: [700, 0, 0.45, 0.08] },
  // bateau plus lent : trois notes qui descendent
  boatDown: { wave: 'triangle', notes: [[440, 0, 0.2], [349, 0.12, 0.2], [262, 0.24, 0.4]], volume: 0.12 },
  // le poursuivant se rapproche : deux petits bips d'alerte
  closer: { wave: 'square', notes: [[587, 0, 0.1], [587, 0.16, 0.12]], volume: 0.045 },
  // rattrapé : grondement sourd
  caught: { wave: 'sawtooth', notes: [[110, 0, 0.7], [104, 0, 0.7]], volume: 0.05, noise: [260, 0, 0.8, 0.14] },
  // on repart : notes qui montent vite
  escape: { wave: 'triangle', notes: [[392, 0, 0.16], [523, 0.08, 0.16], [659, 0.16, 0.16], [784, 0.24, 0.4]], volume: 0.12 },
  // arrivée au ponton : petite fanfare
  arrival: {
    wave: 'triangle',
    notes: [[523, 0, 0.18], [659, 0.12, 0.18], [784, 0.24, 0.18], [1047, 0.36, 0.5], [784, 0.62, 0.2], [1047, 0.74, 0.8]],
    volume: 0.12,
  },
};

const KEY = 'sons';
let ctx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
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
      const { wave, notes, volume, noise } = SOUNDS[name];
      const t0 = ctx.currentTime + 0.02;
      if (noise) playNoise(ctx, t0, ...noise);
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

/** Bruit blanc passé dans un filtre : grave pour un grondement, aigu pour une éclaboussure. */
function playNoise(ac: AudioContext, t0: number, freq: number, start: number, dur: number, volume: number) {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.9;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, t0 + start);
  gain.gain.linearRampToValueAtTime(volume, t0 + start + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t0 + start);
  src.stop(t0 + start + dur + 0.05);
}
