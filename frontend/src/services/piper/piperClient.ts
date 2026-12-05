/**
 * Voix Piper (synthèse neuronale libre, hors ligne) : bien plus naturelles que les voix de l'appareil.
 *
 * - le moteur est livré avec l'application (`piper/`, ≈ 29 Mo, chargé seulement si on choisit une voix Piper) ;
 * - chaque voix (≈ 60 Mo) se télécharge une fois depuis le dépôt officiel de Piper, puis reste sur
 *   l'appareil (cache du navigateur) : ensuite, plus besoin d'Internet ;
 * - la synthèse tourne dans un worker ; on lit phrase par phrase pour que la voix démarre vite.
 */

const CACHE = 'pvpmaths-piper';
const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';

export interface PiperVoice {
  key: string;
  label: string;
  detail: string;
  model: string;
  /** Taille du modèle, pour annoncer le téléchargement et suivre sa progression. */
  bytes: number;
}

export const PIPER_VOICES: PiperVoice[] = [
  { key: 'fr_FR-siwis-medium', label: 'Siwis', detail: 'voix de femme, douce et claire', model: `${HF}/fr/fr_FR/siwis/medium/fr_FR-siwis-medium.onnx`, bytes: 63_201_294 },
  { key: 'fr_FR-tom-medium', label: 'Tom', detail: 'voix d’homme, posée', model: `${HF}/fr/fr_FR/tom/medium/fr_FR-tom-medium.onnx`, bytes: 63_511_038 },
];

export const piperVoice = (key: string) => PIPER_VOICES.find((v) => v.key === key) ?? null;

export function piperSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window && typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined';
}

// ------------------------------------------------------------------ téléchargement
async function has(url: string): Promise<boolean> {
  return !!(await (await caches.open(CACHE)).match(url));
}

/** Les voix déjà sur l'appareil. */
export async function storedVoices(): Promise<string[]> {
  if (!piperSupported()) return [];
  const out: string[] = [];
  for (const v of PIPER_VOICES) if ((await has(v.model)) && (await has(`${v.model}.json`))) out.push(v.key);
  return out;
}

/** Télécharge une voix ; `onProgress` reçoit une fraction de 0 à 1. */
export async function downloadVoice(key: string, onProgress: (k: number) => void, signal?: AbortSignal): Promise<void> {
  const v = piperVoice(key);
  if (!v) throw new Error('Voix inconnue');
  // demander à garder ces fichiers même si l'appareil manque de place
  void navigator.storage?.persist?.().catch(() => false);
  const cache = await caches.open(CACHE);
  const config = await fetch(`${v.model}.json`, { signal });
  if (!config.ok) throw new Error(`Téléchargement impossible (${config.status})`);
  const res = await fetch(v.model, { signal });
  if (!res.ok || !res.body) throw new Error(`Téléchargement impossible (${res.status})`);
  const total = Number(res.headers.get('Content-Length')) || v.bytes;
  const reader = res.body.getReader();
  const chunks: BlobPart[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress(Math.min(1, loaded / total));
  }
  await cache.put(v.model, new Response(new Blob(chunks), { headers: { 'Content-Type': 'application/octet-stream' } }));
  await cache.put(`${v.model}.json`, config);
  // le moteur aussi, pour lire sans réseau dès la première fois
  await warmRuntime();
}

export async function removeVoice(key: string): Promise<void> {
  const v = piperVoice(key);
  if (!v) return;
  const cache = await caches.open(CACHE);
  await Promise.all([cache.delete(v.model), cache.delete(`${v.model}.json`)]);
}

/** Les fichiers du moteur, rangés eux aussi dans le cache (l'application web peut ensuite lire hors ligne). */
async function warmRuntime(): Promise<void> {
  const cache = await caches.open(CACHE);
  await Promise.all(RUNTIME.map(async (f) => {
    const url = new URL(f, piperBase()).href;
    if (!(await cache.match(url))) await cache.add(url).catch(() => undefined);
  }));
}

// ------------------------------------------------------------------ synthèse
const RUNTIME = ['ort.wasm-core.min.js', 'ort-wasm-simd.wasm', 'piper_phonemize.js', 'piper_phonemize.wasm', 'piper_phonemize.data'];

function piperBase(): string {
  return new URL('piper/', document.baseURI).href;
}

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (v: { pcm?: Float32Array; sampleRate?: number }) => void; reject: (e: Error) => void }>();

function call(msg: Record<string, unknown>, transfer: Transferable[] = []): Promise<{ pcm?: Float32Array; sampleRate?: number }> {
  if (!worker) {
    worker = new Worker(new URL('./piper.worker.ts', import.meta.url));
    worker.onmessage = (e) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.ok) p.resolve(e.data);
      else p.reject(new Error(e.data.error));
    };
    worker.onerror = () => {
      for (const p of pending.values()) p.reject(new Error('worker'));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker!.postMessage({ id, base: piperBase(), ...msg }, transfer);
  });
}

/** Prépare la voix (chargement du modèle) pour que la première lecture démarre sans attendre. */
export function warmVoice(key: string): void {
  const v = piperVoice(key);
  if (v) void call({ type: 'warm', model: v.model }).catch(() => undefined);
}

function wav(pcm: Float32Array, sampleRate: number): Blob {
  const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  str(36, 'data');
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
  return new Blob([view.buffer], { type: 'audio/wav' });
}

/** Les phrases, lues une à une : la première est prête bien avant la fin du texte. */
export function sentences(text: string): string[] {
  return (text.match(/[^.!?;:]+[.!?;:]*/g) ?? [text]).map((s) => s.trim()).filter(Boolean);
}

/** Dernières phrases synthétisées : relire un énoncé est immédiat. */
const audioCache = new Map<string, Blob>();
function remember(k: string, b: Blob) {
  audioCache.set(k, b);
  if (audioCache.size > 40) audioCache.delete(audioCache.keys().next().value as string);
}

async function sentenceAudio(model: string, text: string, speed: number): Promise<Blob> {
  const k = `${model}|${speed}|${text}`;
  const hit = audioCache.get(k);
  if (hit) return hit;
  const { pcm, sampleRate } = await call({ type: 'synth', model, text, speed });
  const blob = wav(pcm!, sampleRate!);
  remember(k, blob);
  return blob;
}

let playing: HTMLAudioElement | null = null;
let run = 0;

/**
 * Lit le texte avec une voix Piper. La promesse se termine à la fin de la lecture (ou à l'arrêt) ;
 * elle échoue si la voix ne peut pas lire (pas téléchargée, moteur indisponible) : on se rabat alors
 * sur une voix de l'appareil.
 */
export async function piperSpeak(key: string, text: string, speed: number): Promise<void> {
  const v = piperVoice(key);
  if (!v) throw new Error('Voix inconnue');
  const mine = ++run;
  const parts = sentences(text);
  // on lance la synthèse de la phrase suivante pendant qu'on écoute la précédente
  let next = sentenceAudio(v.model, parts[0], speed);
  for (let i = 0; i < parts.length; i++) {
    const blob = await next;
    if (mine !== run) return;
    if (i + 1 < parts.length) next = sentenceAudio(v.model, parts[i + 1], speed);
    await play(blob, mine);
    if (mine !== run) return;
  }
}

function play(blob: Blob, mine: number): Promise<void> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    playing = audio;
    const done = () => {
      URL.revokeObjectURL(url);
      if (playing === audio) playing = null;
      resolve();
    };
    audio.onended = done;
    audio.onerror = done;
    audio.onpause = () => {
      if (mine !== run) done();
    };
    void audio.play().catch(done);
  });
}

export function piperStop(): void {
  run++;
  playing?.pause();
  playing = null;
}
