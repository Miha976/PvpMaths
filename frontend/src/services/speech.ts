/**
 * Lecture de l'énoncé à voix haute (synthèse vocale du navigateur, en français).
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

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

function frenchVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('fr'));
  return voices.find((v) => v.lang === 'fr-FR' && v.localService) ?? voices.find((v) => v.lang === 'fr-FR') ?? voices[0];
}

export const speech = {
  /** Lit le texte ; `onEnd` est appelé à la fin ou si la lecture est interrompue. */
  speak(text: string, onEnd?: () => void) {
    if (!canSpeak()) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(speakable(text));
    u.lang = 'fr-FR';
    const voice = frenchVoice();
    if (voice) u.voice = voice;
    u.rate = 0.9; // un peu plus lent que la normale
    u.onend = () => onEnd?.();
    u.onerror = () => onEnd?.();
    synth.speak(u);
  },
  stop() {
    if (canSpeak()) window.speechSynthesis.cancel();
  },
};
