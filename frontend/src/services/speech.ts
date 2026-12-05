import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { storage } from './storage';
import { piperSpeak, piperStop, piperSupported, piperVoice, storedVoices, warmVoice } from './piper/piperClient';

/**
 * Lecture de l'énoncé à voix haute, en français : synthèse vocale du navigateur sur le web,
 * moteur de synthèse d'Android dans l'application (la WebView n'en a pas).
 * Pour un enfant qui lit lentement : le problème de maths ne doit pas devenir un problème de lecture.
 *
 * Les écritures mathématiques sont mises en mots avant d'être lues (« 2/3 » → « 2 tiers »,
 * « × » → « fois », « m² » → « mètres carrés »), sinon la voix les lit mal ou pas du tout.
 */

const DENOMINATORS: Record<number, [string, string]> = {
  2: ['demi', 'demis'], 3: ['tiers', 'tiers'], 4: ['quart', 'quarts'], 5: ['cinquième', 'cinquièmes'],
  6: ['sixième', 'sixièmes'], 7: ['septième', 'septièmes'], 8: ['huitième', 'huitièmes'], 9: ['neuvième', 'neuvièmes'],
  10: ['dixième', 'dixièmes'], 12: ['douzième', 'douzièmes'], 100: ['centième', 'centièmes'], 1000: ['millième', 'millièmes'],
};

const UNITS: [RegExp, string][] = [
  [/\bkm²/g, 'kilomètres carrés'], [/\bm²/g, 'mètres carrés'], [/\bcm²/g, 'centimètres carrés'], [/\bdm²/g, 'décimètres carrés'],
  [/\bmm²/g, 'millimètres carrés'], [/\bm³/g, 'mètres cubes'], [/\bcm³/g, 'centimètres cubes'],
  [/(\d)\s*km\/h(?![\wÀ-ÿ²³/])/g, '$1 kilomètres par heure'], [/(\d)\s*km(?![\wÀ-ÿ²³/])/g, '$1 kilomètres'], [/(\d)\s*cm(?![\wÀ-ÿ²³/])/g, '$1 centimètres'],
  [/(\d)\s*mm(?![\wÀ-ÿ²³/])/g, '$1 millimètres'], [/(\d)\s*dm(?![\wÀ-ÿ²³/])/g, '$1 décimètres'], [/(\d)\s*m(?![\wÀ-ÿ²³/])/g, '$1 mètres'],
  [/(\d)\s*kg(?![\wÀ-ÿ²³/])/g, '$1 kilos'], [/(\d)\s*mg(?![\wÀ-ÿ²³/])/g, '$1 milligrammes'], [/(\d)\s*g(?![\wÀ-ÿ²³/])/g, '$1 grammes'],
  [/(\d)\s*cL(?![\wÀ-ÿ²³/])/g, '$1 centilitres'], [/(\d)\s*mL(?![\wÀ-ÿ²³/])/g, '$1 millilitres'], [/(\d)\s*dL(?![\wÀ-ÿ²³/])/g, '$1 décilitres'], [/(\d)\s*[Ll](?![\wÀ-ÿ²³/])/g, '$1 litres'],
  [/(\d)\s*min(?![\wÀ-ÿ²³/])/g, '$1 minutes'], [/(\d)\s*h\s*(\d+)/g, '$1 heures $2'], [/(\d)\s*h(?![\wÀ-ÿ²³/])/g, '$1 heures'], [/(\d)\s*s(?![\wÀ-ÿ²³/])/g, '$1 secondes'],
  [/(\d)\s*€/g, '$1 euros'],
];

/** L'énoncé, écrit pour être lu par une voix. */
export function speakable(text: string): string {
  let s = text
    // 12 345 : un seul nombre (espaces fines et insécables des milliers)
    .replace(/(\d)[   ](?=\d{3}\b)/g, '$1')
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_, n: string, d: string) => {
      const name = DENOMINATORS[Number(d)];
      return name ? `${n} ${Number(n) > 1 ? name[1] : name[0]}` : `${n} sur ${d}`;
    })
    .replace(/(\d)\s*%/g, '$1 pour cent');
  for (const [re, words] of UNITS) s = s.replace(re, words);
  return s
    .replace(/×/g, ' fois ')
    .replace(/÷/g, ' divisé par ')
    .replace(/(\d)\s*[−-]\s*(\d)/g, '$1 moins $2')
    .replace(/(\d)\s*\+\s*(\d)/g, '$1 plus $2')
    .replace(/\s*=\s*\?/g, ' égale combien ?')
    .replace(/\s*=\s*/g, ' égale ')
    .replace(/…/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

const native = Capacitor.isNativePlatform();

export function canSpeak(): boolean {
  if (native || piperSupported()) return true;
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

// ------------------------------------------------------------------ voix disponibles
export interface Voice {
  /** Identifiant stable sur l'appareil. */
  id: string;
  /** Prénom ou nom court, pour la liste. */
  label: string;
  /** Accent, qualité, hors ligne… */
  detail: string;
  natural: boolean;
  offline: boolean;
  score: number;
  /** Voix du navigateur, rang de la voix pour le moteur Android, ou clé d'une voix Piper téléchargée. */
  ref: SpeechSynthesisVoice | number | string;
}

const ACCENTS: Record<string, string> = { FR: 'France', CA: 'Québec', BE: 'Belgique', CH: 'Suisse', LU: 'Luxembourg' };
const NATURAL = /natural|neural|premium|enhanced|amélioré|online|google|network/i;

function accent(lang: string): string {
  const region = lang.replace('_', '-').split('-')[1]?.toUpperCase() ?? 'FR';
  return ACCENTS[region] ?? region;
}

/** « Microsoft Denise Online (Natural) - French (France) » → « Denise ». */
function shortName(name: string): string {
  const s = name
    .replace(/\(.*?\)/g, '')
    .replace(/\s+-\s+.*$/, '')
    .replace(/\b(Microsoft|Apple|Online|Desktop|Natural|Neural|Premium|Enhanced|français|francais|French|France|Canada|Voice)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s || (/google/i.test(name) ? 'Google' : name);
}

function score(lang: string, name: string, local: boolean): number {
  let n = /^fr[-_]fr/i.test(lang) ? 30 : 10;
  if (/natural|neural/i.test(name)) n += 60;
  if (/premium|enhanced|amélioré/i.test(name)) n += 50;
  if (/google|network/i.test(name)) n += 30;
  if (/online/i.test(name)) n += 20;
  if (/espeak|compact|eloquence/i.test(name)) n -= 40;
  if (!local) n += 5;
  return n;
}

async function rawVoices(): Promise<Voice[]> {
  if (native) {
    const { voices } = await TextToSpeech.getSupportedVoices();
    let k = 0;
    return voices
      .map((v, i) => ({ v, i }))
      .filter(({ v }) => v.lang.toLowerCase().startsWith('fr'))
      .map(({ v, i }) => {
        const online = /network/i.test(v.name) || !v.localService;
        return {
          id: `${i}:${v.name}`,
          label: `Voix ${++k}`,
          detail: `${accent(v.lang)}${online ? ', en ligne' : ''}`,
          natural: online,
          offline: !online,
          score: score(v.lang, v.name, !online),
          ref: i,
        };
      });
  }
  const synth = window.speechSynthesis;
  let list = synth.getVoices();
  if (!list.length) {
    // Chrome charge ses voix après coup
    list = await new Promise<SpeechSynthesisVoice[]>((resolve) => {
      const done = () => resolve(synth.getVoices());
      synth.addEventListener('voiceschanged', done, { once: true });
      setTimeout(done, 1500);
    });
  }
  return list
    .filter((v) => v.lang.toLowerCase().startsWith('fr'))
    .map((v) => {
      const natural = NATURAL.test(v.name) && !/espeak/i.test(v.name);
      return {
        id: v.voiceURI || v.name,
        label: shortName(v.name),
        detail: [accent(v.lang), natural ? 'voix naturelle' : '', v.localService ? '' : 'en ligne'].filter(Boolean).join(', '),
        natural,
        offline: v.localService,
        score: score(v.lang, v.name, v.localService),
        ref: v,
      };
    });
}

/** Les voix Piper téléchargées : les plus naturelles de toutes, et hors ligne. */
async function piperVoices(): Promise<Voice[]> {
  const keys = await storedVoices().catch(() => []);
  return keys.map((key) => {
    const v = piperVoice(key)!;
    return { id: `piper:${key}`, label: v.label, detail: `${v.detail}, hors ligne`, natural: true, offline: true, score: 1000, ref: key };
  });
}

let cache: Promise<Voice[]> | null = null;

/** Les voix françaises : celles de Piper téléchargées, puis celles de l'appareil, les plus naturelles d'abord. */
export function listVoices(): Promise<Voice[]> {
  if (!canSpeak()) return Promise.resolve([]);
  cache ??= Promise.all([piperVoices(), rawVoices().catch(() => [] as Voice[])])
    .then(([p, d]) => [...p, ...d].sort((a, b) => b.score - a.score))
    .catch(() => []);
  return cache;
}

/** Après un téléchargement ou une suppression de voix : la liste est relue. */
export function refreshVoices(): Promise<Voice[]> {
  cache = null;
  return listVoices();
}

const isPiper = (v?: Voice) => !!v && typeof v.ref === 'string';
/** Vitesse d'une voix Piper (1 : son débit naturel, déjà posé). */
const PIPER_SPEED: Record<Pace, number> = { lent: 0.8, normal: 1, rapide: 1.15 };

// ------------------------------------------------------------------ réglages (propres à l'appareil)
export type Pace = 'lent' | 'normal' | 'rapide';
export const PACES: { key: Pace; label: string; rate: number }[] = [
  { key: 'lent', label: '🐢 Lent', rate: 0.75 },
  { key: 'normal', label: 'Normal', rate: 0.9 },
  { key: 'rapide', label: '🐇 Rapide', rate: 1.05 },
];
export interface VoiceSettings {
  /** null : la meilleure voix de l'appareil. */
  voice: string | null;
  pace: Pace;
}

const KEY = 'voix';
let settings: VoiceSettings = { voice: null, pace: 'normal' };
void storage.get(KEY).then((raw) => {
  try {
    if (raw) settings = { ...settings, ...(JSON.parse(raw) as Partial<VoiceSettings>) };
  } catch {
    /* réglage illisible : on garde les valeurs par défaut */
  }
});

export const voiceSettings = {
  get: (): VoiceSettings => settings,
  set(next: Partial<VoiceSettings>) {
    settings = { ...settings, ...next };
    void storage.set(KEY, JSON.stringify(settings));
  },
};

async function pick(id: string | null): Promise<{ chosen?: Voice; fallback?: Voice }> {
  const voices = await listVoices();
  const chosen = (id && voices.find((v) => v.id === id)) || voices[0];
  // si une voix échoue (pas de réseau, voix Piper indisponible), on se rabat sur la meilleure voix hors ligne de l'appareil
  const fallback = voices.find((v) => v.offline && v !== chosen && !isPiper(v));
  return { chosen, fallback };
}

/** Prépare la voix choisie (une voix Piper charge son modèle) : la première lecture démarre plus vite. */
export function warmUp(): void {
  void pick(settings.voice).then(({ chosen }) => {
    if (isPiper(chosen)) warmVoice(chosen!.ref as string);
  });
}

let ticket = 0;

export const speech = {
  /**
   * Lit le texte ; `onEnd` est appelé à la fin ou si la lecture est interrompue.
   * `options` sert à essayer une voix ou une vitesse sans changer le réglage.
   */
  speak(text: string, onEnd?: () => void, options: Partial<VoiceSettings> = {}) {
    if (!canSpeak()) return;
    const mine = ++ticket;
    const said = speakable(text);
    const { voice, pace } = { ...settings, ...options };
    const rate = PACES.find((p) => p.key === pace)?.rate ?? 0.9;
    const end = () => {
      if (mine === ticket) onEnd?.();
    };
    // voix Piper : lue par l'application ; en cas d'échec, une voix de l'appareil prend le relais
    const deviceSay = (v?: Voice) => (native ? nativeSay(v) : webSay(v, false));
    const nativeSay = async (v?: Voice) => {
      try {
        await TextToSpeech.speak({ text: said, lang: 'fr-FR', rate, voice: v?.ref as number | undefined, category: 'playback' });
      } catch {
        /* rien à lire */
      }
      end();
    };
    const webSay = (v: Voice | undefined, retry: boolean, fallback?: Voice) => {
      const synth = window.speechSynthesis;
      const u = new SpeechSynthesisUtterance(said);
      u.lang = 'fr-FR';
      if (v) {
        u.voice = v.ref as SpeechSynthesisVoice;
        u.lang = u.voice.lang;
      }
      u.rate = rate;
      u.onend = end;
      u.onerror = (e) => {
        if (retry && fallback && e.error !== 'interrupted' && e.error !== 'canceled' && mine === ticket) webSay(fallback, false);
        else end();
      };
      synth.speak(u);
    };
    piperStop();

    void pick(voice).then(async ({ chosen, fallback }) => {
      if (mine !== ticket) return;
      if (isPiper(chosen)) {
        try {
          await piperSpeak(chosen!.ref as string, said, PIPER_SPEED[pace] ?? 1);
          end();
        } catch {
          if (mine === ticket) deviceSay(fallback);
        }
        return;
      }
      if (native) {
        await TextToSpeech.stop().catch(() => {});
        try {
          await TextToSpeech.speak({ text: said, lang: 'fr-FR', rate, voice: chosen?.ref as number | undefined, category: 'playback' });
          end();
        } catch {
          if (mine === ticket && fallback) await nativeSay(fallback);
          else end();
        }
        return;
      }
      window.speechSynthesis.cancel();
      webSay(chosen, true, fallback);
    });
  },
  stop() {
    ticket++;
    piperStop();
    if (native) void TextToSpeech.stop().catch(() => {});
    else if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  },
};
