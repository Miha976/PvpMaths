import { useEffect, useRef, useState } from 'react';

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Lecteur de QR code dans l'application : la caméra arrière, et chaque image lue jusqu'à trouver un code.
 * Il sert à rejoindre une partie depuis l'appli installée : l'appareil photo du téléphone, lui, ouvrirait le lien
 * dans le navigateur, où le profil n'existe pas.
 * `BarcodeDetector` quand le navigateur l'a (Chrome sur Android), sinon jsQR, chargé seulement à ce moment-là.
 */
export function QrScanner({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const done = useRef(onResult);
  done.current = onResult;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Cet appareil ne permet pas d’utiliser la caméra ici. Tape plutôt le code de la partie.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        setError('La caméra est refusée ou indisponible. Autorise-la dans les réglages, ou tape le code de la partie.');
        return;
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      const v = video.current!;
      v.srcObject = stream;
      await v.play().catch(() => undefined);

      const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
      const detector = Native ? new Native({ formats: ['qr_code'] }) : null;
      const jsQR = detector ? null : (await import('jsqr')).default;

      const tick = async () => {
        if (stopped) return;
        if (v.readyState >= 2 && v.videoWidth) {
          let text: string | null = null;
          if (detector) {
            text = (await detector.detect(v).catch(() => []))[0]?.rawValue ?? null;
          } else if (jsQR && ctx) {
            // une image réduite suffit et reste rapide sur un vieux téléphone
            const scale = Math.min(1, 640 / v.videoWidth);
            canvas.width = Math.round(v.videoWidth * scale);
            canvas.height = Math.round(v.videoHeight * scale);
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            text = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
          }
          if (text) {
            done.current(text);
            return;
          }
        }
        timer = window.setTimeout(() => void tick(), 200);
      };
      void tick();
    };
    void start();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="flex flex-col items-center gap-3">
      {error ? (
        <p className="font-bold text-redpen" role="alert">{error}</p>
      ) : (
        <div className="relative w-full max-w-xs overflow-hidden rounded-2xl border-[3px] border-ink bg-ink">
          <video ref={video} className="aspect-square w-full object-cover" muted playsInline aria-label="Caméra : vise le QR code" />
          <span className="pointer-events-none absolute inset-[18%] rounded-xl border-4 border-white/80" aria-hidden />
        </div>
      )}
      {!error && <p className="text-ink-soft">Vise le QR code affiché sur l’écran de l’hôte.</p>}
      <button type="button" className="btn btn-paper" onClick={onClose}>Fermer la caméra</button>
    </div>
  );
}

/** Le code de partie d'un QR code : un lien « …#/duel/ABCD », ou le code seul. */
export function duelCodeFrom(text: string): string | null {
  const m = text.match(/#\/duel\/([A-Za-z0-9]{4})\b/) ?? text.trim().match(/^([A-Za-z0-9]{4})$/);
  return m ? m[1].toUpperCase() : null;
}
