import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { appel, aujourdhui, ErreurApi, jourFr, type Lecture, LECTURES, type Source } from '../api';
import { useMoi } from '../App';
import { Alerte, Attente, Champ, useDonnees } from '../commun';

export function FormSource({ source, onFermer, onFait }: { source: Source | null; onFermer: () => void; onFait: (cle: string) => void }) {
  const boite = useRef<HTMLDialogElement>(null);
  const [s, setS] = useState({ titre: source?.titre ?? '', url: source?.url ?? '', verifie: source?.verifie ?? aujourdhui(), lecture: source?.lecture ?? 'entiere' as Lecture });
  const [erreur, setErreur] = useState<ErreurApi | null>(null);
  const [occupe, setOccupe] = useState(false);
  useEffect(() => { if (!boite.current?.open) boite.current?.showModal(); }, []);
  const envoyer = async () => {
    setOccupe(true);
    setErreur(null);
    try {
      const r = await appel<{ cle: string }>(source ? `/sources/${source.cle}` : '/sources', source ? 'PUT' : 'POST', { ...s, revision: source?.revision });
      onFait(r.cle);
    } catch (e) { setErreur(e as ErreurApi); setOccupe(false); }
  };
  return (
    <dialog ref={boite} onClose={onFermer} onKeyDown={(e) => e.stopPropagation()} className="sheet w-full max-w-lg p-6 text-ink backdrop:bg-ink/60" aria-labelledby="titre-source">
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void envoyer(); }}>
        <h2 id="titre-source" className="text-xl">{source ? 'Modifier la source' : 'Ajouter une source'}</h2>
        <Alerte erreur={erreur} />
        <Champ label="Titre" aide="Affiché aux joueurs après la réponse. Exemple : « Insee, populations légales »."><input className="field" required value={s.titre} onChange={(e) => setS({ ...s, titre: e.target.value })} /></Champ>
        <Champ label="Adresse de la page"><input className="field" type="url" required placeholder="https://…" value={s.url} onChange={(e) => setS({ ...s, url: e.target.value })} /></Champ>
        <Champ label="Vérifiée le"><input className="field" type="date" required max={aujourdhui()} value={s.verifie} onChange={(e) => setS({ ...s, verifie: e.target.value })} /></Champ>
        <Champ label="Lecture">
          <select className="field" value={s.lecture} onChange={(e) => setS({ ...s, lecture: e.target.value as Lecture })}>
            {(Object.keys(LECTURES) as Lecture[]).map((l) => <option key={l} value={l}>{LECTURES[l]}</option>)}
          </select>
        </Champ>
        <div className="flex gap-3">
          <button type="submit" className="btn btn-primary" disabled={occupe}>Enregistrer</button>
          <button type="button" className="btn btn-ghost" onClick={() => boite.current?.close()}>Annuler</button>
        </div>
      </form>
    </dialog>
  );
}

export function Sources() {
  const moi = useMoi();
  const { donnees, erreur, recharger } = useDonnees<Source[]>('/sources');
  const [ouverte, setOuverte] = useState<Source | 'nouvelle' | null>(null);
  if (erreur) return <Alerte erreur={erreur} />;
  if (!donnees) return <Attente />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Sources</h1>
        <button type="button" className="btn btn-primary" onClick={() => setOuverte('nouvelle')}>Ajouter une source</button>
      </div>
      <ul className="sheet divide-y divide-paper-line">
        {donnees.map((s) => (
          <li key={s.cle} className="grid gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[1fr_auto_auto] sm:items-center">
            <span className="min-w-0">
              <a className="font-bold text-pen-dark underline" href={s.url} target="_blank" rel="noreferrer">{s.titre}</a>
              <span className="aide block">Vérifiée le {jourFr(s.verifie)} · <Link className="underline" to={`/questions?source=${encodeURIComponent(s.cle)}`}>{s.questions} question{s.questions > 1 ? 's' : ''}</Link></span>
            </span>
            <span className={`etat justify-self-start ${s.lecture === 'entiere' ? 'bg-ok-light text-ok' : 'bg-marker-soft'}`}>{LECTURES[s.lecture]}</span>
            {moi.role !== 'auteur' && <button type="button" className="justify-self-start font-bold text-pen underline" aria-label={`Modifier ${s.titre}`} onClick={() => setOuverte(s)}>Modifier</button>}
          </li>
        ))}
      </ul>
      {ouverte && <FormSource source={ouverte === 'nouvelle' ? null : ouverte} onFermer={() => setOuverte(null)} onFait={() => { setOuverte(null); recharger(); }} />}
    </div>
  );
}
