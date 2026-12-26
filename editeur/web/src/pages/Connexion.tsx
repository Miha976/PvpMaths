import { Maki } from '@jeu/views/components/Lagon';
import type { ReactNode } from 'react';
import { garderJeton, type Membre } from '../api';
import { Alerte, Attente, useDonnees } from '../commun';

type Mode = { mode: 'dev'; comptes: Membre[] } | { mode: 'neon'; url: string };

export function Connexion({ onEntree, alerte }: { onEntree: () => void; alerte: ReactNode }) {
  const { donnees, erreur } = useDonnees<Mode>('/connexion');
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-4">
      <div className="flex items-center gap-3"><Maki className="h-16 w-16" /><h1 className="text-2xl">Édition des questions</h1></div>
      {alerte}
      <Alerte erreur={erreur} />
      {!donnees && !erreur && <Attente />}
      {donnees?.mode === 'dev' && (
        <section className="sheet flex flex-col gap-3 p-5">
          <p>Version de test sur cet ordinateur : choisis un compte, sans mot de passe.</p>
          {donnees.comptes.map((m) => (
            <button key={m.id} type="button" className="btn btn-paper justify-between" onClick={() => { garderJeton(`dev:${m.email}`); onEntree(); }}>
              <span>{m.nom}</span><span className="font-body text-sm font-normal">{m.role}</span>
            </button>
          ))}
        </section>
      )}
      {donnees?.mode === 'neon' && <p className="sheet p-5">La connexion en ligne n’est pas encore branchée.</p>}
    </main>
  );
}
