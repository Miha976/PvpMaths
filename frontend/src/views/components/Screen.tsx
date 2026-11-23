import type { ReactNode } from 'react';

/** Gabarit d'écran : colonne centrée, plus large sur ordinateur. */
export function Screen({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <main className={`mx-auto flex w-full flex-col px-4 pb-8 sm:px-6 lg:pl-24 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}>
      {children}
    </main>
  );
}

export function ErrorNote({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="sheet flex flex-col gap-3 border-redpen p-4" role="alert">
      <p className="font-bold text-redpen">{message}</p>
      {action}
    </div>
  );
}
