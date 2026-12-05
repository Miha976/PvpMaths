/** Typographie française : pas de « ni de ! seul en début ou fin de ligne. */
export function nbsp(text: string): string {
  return text.replace(/« /g, '«\u00a0').replace(/ ([»!?:;])/g, '\u00a0$1').replace(/(\d) h (\d)/g, '$1\u00a0h\u00a0$2');
}

/** Un texte d'histoire écrit dans les fichiers d'énigmes : paragraphes séparés par une ligne vide. */
export function StoryText({ text, className = '' }: { text: string; className?: string }) {
  const paragraphs = text.split(/\n\s*\n/).map((p) => nbsp(p.replace(/\s*\n\s*/g, ' ').trim())).filter(Boolean);
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {paragraphs.map((p, i) => <p key={i}>{p}</p>)}
    </div>
  );
}

/** Le parchemin d'Odile Brouillon (son message, les pages de son journal). */
export function Parchment({ title, text, children }: { title?: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="parchment">
      {title && <h3 className="mb-2 font-display text-xl font-extrabold">{title}</h3>}
      <StoryText text={text} />
      {children}
    </div>
  );
}
