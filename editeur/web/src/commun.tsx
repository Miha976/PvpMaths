import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { appel, ErreurApi, type Fiche } from './api';

/** Charge une adresse de l'API ; `recharger` la relit. */
export function useDonnees<T>(chemin: string) {
  const [donnees, setDonnees] = useState<T | null>(null);
  const [erreur, setErreur] = useState<ErreurApi | null>(null);
  const [tour, setTour] = useState(0);
  useEffect(() => {
    let vivant = true;
    setErreur(null);
    appel<T>(chemin).then((d) => vivant && setDonnees(d), (e: ErreurApi) => vivant && setErreur(e));
    return () => { vivant = false; };
  }, [chemin, tour]);
  const recharger = useCallback(() => setTour((t) => t + 1), []);
  return { donnees, setDonnees, erreur, recharger };
}

export function Alerte({ erreur }: { erreur: ErreurApi | null }) {
  if (!erreur) return null;
  return (
    <div role="alert" className="rounded-2xl bg-redpen-light px-4 py-3 text-redpen">
      <p className="font-bold">{erreur.message}</p>
      {erreur.problemes.length > 0 && <ul className="list-disc pl-5">{erreur.problemes.map((p) => <li key={p}>{p}</li>)}</ul>}
    </div>
  );
}

export const Attente = () => <p className="py-10 text-center text-ink-soft" role="status">Chargement…</p>;

export function Champ({ label, aide, children }: { label: string; aide?: ReactNode; children: ReactNode }) {
  return <label className="block"><span className="libelle">{label}</span>{children}{aide && <span className="aide">{aide}</span>}</label>;
}

export function Etats({ f }: { f: Fiche }) {
  const cours = f.en_cours?.etat;
  return (
    <span className="flex flex-wrap gap-1.5">
      {f.retiree && <span className="etat bg-redpen-light text-redpen">Retirée</span>}
      {f.en_jeu && !f.retiree && <span className="etat bg-ok-light text-ok">En jeu</span>}
      {f.en_jeu?.reprise && !f.retiree && <span className="etat bg-marker-soft text-ink">Jamais relue</span>}
      {cours === 'brouillon' && <span className="etat bg-paper-line text-ink">{f.en_jeu ? 'Correction en brouillon' : 'Brouillon'}</span>}
      {cours === 'a_relire' && <span className="etat bg-pen text-white">À relire</span>}
      {cours === 'relue' && <span className="etat bg-ok text-white">Relue</span>}
    </span>
  );
}
