/**
 * Synthèse vocale Piper, dans un worker classique (le calcul ne bloque jamais l'interface).
 *
 * Deux moteurs, servis par l'application elle-même dans `piper/` (rien ne vient d'un CDN) :
 * - piper_phonemize (espeak-ng compilé en WebAssembly) : le texte devient une suite de phonèmes ;
 * - ONNX Runtime : le modèle de la voix transforme ces phonèmes en son.
 * Le modèle de la voix (≈ 60 Mo) est téléchargé une fois par l'application et rangé dans le cache
 * du navigateur ; le worker le lit dans ce cache.
 *
 * Messages : { id, type: 'synth', base, model, text, speed } → { id, ok, pcm (Float32Array), sampleRate }.
 */

declare function importScripts(...urls: string[]): void;
/* eslint-disable @typescript-eslint/no-explicit-any */
declare const ort: any;
declare const createPiperPhonemize: (module: Record<string, unknown>) => Promise<any>;

// même nom que dans piperClient.ts
const PIPER_CACHE = 'pvpmaths-piper';

interface VoiceConfig {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  num_speakers?: number;
}

let base = '';
let runtime: Promise<void> | null = null;
let phonemizerFiles: Promise<{ wasm: ArrayBuffer; data: ArrayBuffer }> | null = null;
const voices = new Map<string, Promise<{ session: any; config: VoiceConfig }>>();

/** Charge ONNX Runtime (une fois). Un seul fil d'exécution : pas besoin d'isolation cross-origin. */
function loadRuntime(): Promise<void> {
  runtime ??= (async () => {
    importScripts(`${base}ort.wasm-core.min.js`, `${base}piper_phonemize.js`);
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = base;
  })();
  return runtime;
}

/** Les fichiers du phonémiseur, gardés en mémoire : il est recréé à chaque phrase (son main() se termine). */
function loadPhonemizer() {
  phonemizerFiles ??= Promise.all([
    fetch(`${base}piper_phonemize.wasm`).then((r) => r.arrayBuffer()),
    fetch(`${base}piper_phonemize.data`).then((r) => r.arrayBuffer()),
  ]).then(([wasm, data]) => ({ wasm, data }));
  return phonemizerFiles;
}

async function cached(url: string): Promise<Response> {
  const hit = await (await caches.open(PIPER_CACHE)).match(url);
  if (!hit) throw new Error('voix-absente');
  return hit;
}

function loadVoice(model: string) {
  let v = voices.get(model);
  if (!v) {
    v = (async () => {
      await loadRuntime();
      const [config, bytes] = await Promise.all([
        cached(`${model}.json`).then((r) => r.json() as Promise<VoiceConfig>),
        cached(model).then((r) => r.arrayBuffer()),
      ]);
      const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
      return { session, config };
    })();
    v.catch(() => voices.delete(model));
    voices.set(model, v);
  }
  return v;
}

async function phonemize(text: string, language: string): Promise<number[]> {
  const { wasm, data } = await loadPhonemizer();
  return new Promise((resolve, reject) => {
    let ids: number[] | null = null;
    void createPiperPhonemize({
      wasmBinary: wasm,
      // le paquet de données d'espeak-ng, déjà en mémoire : pas de nouveau téléchargement
      getPreloadedPackage: () => data,
      locateFile: (file: string) => `${base}${file}`,
      print: (line: string) => {
        try {
          ids = JSON.parse(line).phoneme_ids;
        } catch {
          /* autre sortie : ignorée */
        }
      },
      printErr: () => undefined,
    }).then((module) => {
      module.callMain(['-l', language, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
      if (ids) resolve(ids);
      else reject(new Error('phonèmes'));
    }, reject);
  });
}

async function synth(model: string, text: string, speed: number) {
  const { session, config } = await loadVoice(model);
  const ids = await phonemize(text, config.espeak.voice);
  const { noise_scale, length_scale, noise_w } = config.inference;
  const feeds: Record<string, unknown> = {
    input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
    // plus la phrase est « longue », plus la voix est lente
    scales: new ort.Tensor('float32', Float32Array.from([noise_scale, length_scale / speed, noise_w]), [3]),
  };
  if ((config.num_speakers ?? 1) > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
  const { output } = await session.run(feeds);
  return { pcm: output.data as Float32Array, sampleRate: config.audio.sample_rate };
}

const scope = self as unknown as { onmessage: (e: MessageEvent) => void; postMessage: (m: unknown, t?: Transferable[]) => void };

scope.onmessage = async (e: MessageEvent) => {
  const { id, type } = e.data;
  try {
    base = e.data.base;
    if (type === 'warm') {
      await Promise.all([loadVoice(e.data.model), loadPhonemizer()]);
      scope.postMessage({ id, ok: true });
    } else if (type === 'synth') {
      const { pcm, sampleRate } = await synth(e.data.model, e.data.text, e.data.speed);
      scope.postMessage({ id, ok: true, pcm, sampleRate }, [pcm.buffer]);
    }
  } catch (err) {
    scope.postMessage({ id, ok: false, error: (err as Error).message });
  }
};
