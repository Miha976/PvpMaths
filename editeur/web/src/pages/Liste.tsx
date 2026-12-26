import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { type Fiche, jourFr, lien, type Matiere, MATIERES, NIVEAUX, type Source } from '../api';
import { Alerte, Attente, Etats, useDonnees } from '../commun';

const simple = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const JOUR = 86_400_000;

const ETATS: Record<string, [string, (f: Fiche, s?: Source) => boolean]> = {
  brouillon: ['Brouillons', (f) => f.en_cours?.etat === 'brouillon'],
  a_relire: ['À relire', (f) => f.en_cours?.etat === 'a_relire'],
  en_jeu: ['En jeu', (f) => !!f.en_jeu && !f.retiree],
  jamais_relue: ['En jeu, jamais relues', (f) => !!f.en_jeu?.reprise && !f.retiree],
  perime: ['Bientôt périmées (90 jours)', (f) => {
    const fin = (f.en_cours ?? f.en_jeu)?.jusqu_au;
    return !!fin && new Date(fin).getTime() - Date.now() < 90 * JOUR;
  }],
  source: ['Source à revérifier', (_, s) => !!s && (s.lecture === 'inconnue' || Date.now() - new Date(s.verifie).getTime() > 365 * JOUR)],
};

export function Liste() {
  const { donnees, erreur } = useDonnees<Fiche[]>('/questions');
  const sources = useDonnees<Source[]>('/sources');
  // les filtres sont dans l'adresse : on les retrouve en revenant d'une fiche
  const [p, setP] = useSearchParams();
  const filtre = (cle: string) => p.get(cle) ?? '';
  const choisir = (cle: string, v: string) => setP((a) => { if (v) a.set(cle, v); else a.delete(cle); return a; }, { replace: true });
  const [q, matiere, niveau, etat, source] = ['q', 'matiere', 'niveau', 'etat', 'source'].map(filtre);

  const visibles = useMemo(() => {
    const parCle = new Map(sources.donnees?.map((s) => [s.cle, s]));
    const mots = simple(q).split(/\s+/).filter(Boolean);
    return (donnees ?? []).filter((f) => {
      const v = f.en_cours ?? f.en_jeu;
      if (!v) return false;
      const texte = simple([f.id, v.question, ...v.choix, v.explication].join(' '));
      return mots.every((m) => texte.includes(m)) && (!matiere || f.matiere === matiere) && (!niveau || v.niveau === Number(niveau))
        && (!source || v.source === source) && (!etat || !ETATS[etat] || ETATS[etat][1](f, parCle.get(v.source ?? '')));
    });
  }, [donnees, sources.donnees, q, matiere, niveau, etat, source]);

  if (erreur) return <Alerte erreur={erreur} />;
  if (!donnees) return <Attente />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Questions</h1>
        <Link to="/nouvelle" className="btn btn-primary">Écrire une question</Link>
      </div>
      <Alerte erreur={sources.erreur} />
      <div className="sheet grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <input className="field" type="search" placeholder="Chercher un mot…" aria-label="Chercher" value={q} onChange={(e) => choisir('q', e.target.value)} />
        <select className="field" aria-label="Matière" value={matiere} onChange={(e) => choisir('matiere', e.target.value)}>
          <option value="">Matières : toutes</option>
          {(Object.keys(MATIERES) as Matiere[]).map((m) => <option key={m} value={m}>{MATIERES[m]}</option>)}
        </select>
        <select className="field" aria-label="Niveau" value={niveau} onChange={(e) => choisir('niveau', e.target.value)}>
          <option value="">Niveaux : tous</option>
          {[1, 2, 3].map((n) => <option key={n} value={n}>{NIVEAUX[n]}</option>)}
        </select>
        <select className="field" aria-label="État" value={etat} onChange={(e) => choisir('etat', e.target.value)}>
          <option value="">États : tous</option>
          {Object.entries(ETATS).map(([k, [nom]]) => <option key={k} value={k}>{nom}</option>)}
        </select>
        <select className="field" aria-label="Source" value={source} onChange={(e) => choisir('source', e.target.value)}>
          <option value="">Sources : toutes</option>
          {sources.donnees?.map((s) => <option key={s.cle} value={s.cle}>{s.titre}</option>)}
        </select>
      </div>
      <p className="aide" role="status">{visibles.length} question{visibles.length > 1 ? 's' : ''} sur {donnees.length}</p>
      {visibles.length === 0 ? (
        <p className="sheet p-6 text-center">Aucune question ne correspond à ces filtres.{' '}
          <button type="button" className="font-bold text-pen underline" onClick={() => setP({}, { replace: true })}>Tout afficher</button></p>
      ) : (
        <ul className="sheet divide-y divide-paper-line overflow-hidden">
          {visibles.map((f) => {
            const v = (f.en_cours ?? f.en_jeu)!;
            return (
              <li key={f.id}>
                <Link to={lien(f.id)} className="grid gap-x-4 gap-y-1 px-4 py-3 hover:bg-pen-light sm:grid-cols-[1fr_auto] sm:items-center">
                  <span className="min-w-0">
                    <span className="block font-bold leading-snug">{v.question}</span>
                    <span className="aide">{v.choix[0] || 'Pas encore de réponse'} · {MATIERES[f.matiere]} · {NIVEAUX[v.niveau]}
                      {v.jusqu_au && ` · jusqu’au ${jourFr(v.jusqu_au)}`}</span>
                  </span>
                  <Etats f={f} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
