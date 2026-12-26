import qrcode from 'qrcode-generator';
import { useMemo } from 'react';

/** QR code dessiné en SVG (net à toutes les tailles), avec sa marge blanche. */
export function QrCode({ text, label, size = 220, className = '' }: { text: string; label: string; size?: number; className?: string }) {
  const { n, path } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    }
    return { n: count + 8, path: d };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${n} ${n}`} width={size} height={size} role="img" aria-label={label}
      className={`rounded-xl border-2 border-ink bg-white ${className}`} shapeRendering="crispEdges">
      <path d={path} fill="#1D2B53" />
    </svg>
  );
}
