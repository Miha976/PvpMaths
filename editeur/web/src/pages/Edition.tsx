import { useCallback, useEffect, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import { appel, type Champs, ErreurApi, type Fiche, jourFr, lien, type Matiere, MATIERES, NIVEAUX, type Source, type Version } from '../api';
import { useMoi } from '../App';
import { Alerte, Attente, Champ, Etats, useDonnees } from '../commun';
import { Apercu } from './Apercu';
import { FormSource } from './Sources';

const VIDE: Champs = { niveau: 2, question: '', choix: ['', '', '', ''], explication: '', source: null, jusqu_au: null };
const ETAT_VERSION = { brouillon: 'brouillon', a_relire: 'à relire', relue: 'relue', publiee: 'en jeu', remplacee: 'remplacée' };

function champsDe(v: Version | null | undefined): Champs {
  if (!v) return VIDE;
  const { niveau, question, choix, explication, source, jusqu_au } = v;
  return { niveau, question, choix: [...choix, ...Array<string>(Math.max(0, 4 - choix.length)).fill('')], explication, source, jusqu_au };
}
/** Ce qui est envoyé : les mauvais choix laissés vides sont ignorés. */
const aEnvoyer = (v: Champs): Champs => ({ ...v, choix: v.choix.filter((c, i) => i === 0 || c.trim()) });

export function Edition() {
  const { id } = useParams();
  const { donnees: sources, erreur: erreurSources, recharger } = useDonnees<Source[]>('/sources');
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [erreur, setErreur] = useState<ErreurApi | null>(null);
  useEffect(() => {
    let vivant = true;
    setFiche(null);
    setErreur(null);
    if (id) appel<Fiche>(lien(id)).then((f) => vivant && setFiche(f), (e) => vivant && setErreur(e));
    return () => { vivant = false; };
  }, [id]);
  if (erreur ?? erreurSources) return <Alerte erreur={erreur ?? erreurSources} />;
  if (!sources || (id && fiche?.id !== id)) return <Attente />;
  return <Formulaire key={id ?? 'nouvelle'} fiche={id ? fiche : null} sources={sources} setFiche={setFiche} rechargerSources={recharger} />;
}

interface Props { fiche: Fiche | null; sources: Source[]; setFiche: (f: Fiche) => void; rechargerSources: () => void }

function Formulaire({ fiche, sources, setFiche, rechargerSources }: Props) {
  const moi = useMoi();
  const aller = useNavigate();
  const courante = fiche?.en_cours ?? fiche?.en_jeu;
  const [v, setV] = useState<Champs>(() => champsDe(courante));
  const [matiere, setMatiere] = useState<Matiere>(fiche?.matiere ?? 'geographie');
  const [problemes, setProblemes] = useState<string[] | null>(null);
  const [erreur, setErreur] = useState<ErreurApi | null>(null);
  const [info, setInfo] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [nouvelleSource, setNouvelleSource] = useState(false);

  const envoi = JSON.stringify(aEnvoyer(v));
  const change = envoi !== JSON.stringify(aEnvoyer(champsDe(courante)));
  const lectureSeule = !!fiche?.retiree || (!!fiche?.en_cours && moi.role === 'auteur' && !fiche.en_cours.auteurs.some((a) => a.id === moi.id));
  const modifier = (p: Partial<Champs>) => { setInfo(''); setV((a) => ({ ...a, ...p })); };

  // les contrôles du jeu, un instant après la dernière frappe
  useEffect(() => {
    let vivant = true;
    const t = setTimeout(() => {
      appel<{ problemes: string[] }>('/controle', 'POST', { ...JSON.parse(envoi), id: fiche?.id, matiere })
        .then((r) => vivant && setProblemes(r.problemes), () => vivant && setProblemes(null));
    }, 400);
    return () => { vivant = false; clearTimeout(t); };
  }, [envoi, matiere, fiche?.id]);

  // ne pas perdre une saisie en quittant la page
  const blocage = useBlocker(useCallback(() => change && !occupe && !lectureSeule, [change, occupe, lectureSeule]));
  useEffect(() => {
    if (!change || lectureSeule) return;
    const garde = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', garde);
    return () => window.removeEventListener('beforeunload', garde);
  }, [change, lectureSeule]);

  const faire = async (action: () => Promise<void>) => {
    setOccupe(true);
    setErreur(null);
    setInfo('');
    try { await action(); } catch (e) { setErreur(e as ErreurApi); } finally { setOccupe(false); }
  };
  const recevoir = (f: Fiche) => { setFiche(f); setV(champsDe(f.en_cours ?? f.en_jeu)); };
  const enregistrer = async (): Promise<Fiche> => {
    const corps = JSON.parse(envoi) as Champs;
    const f = fiche
      ? change ? await appel<Fiche>(`${lien(fiche.id)}/brouillon`, 'PUT', { ...corps, revision: courante!.revision }) : fiche
      : await appel<Fiche>('/questions', 'POST', { ...corps, matiere });
    if (fiche) recevoir(f);
    return f;
  };
  const sauver = () => faire(async () => {
    const f = await enregistrer();
    if (fiche) setInfo('Brouillon enregistré.'); else aller(lien(f.id), { replace: true });
  });
  const soumettre = () => faire(async () => {
    const f = await enregistrer();
    const envoyee = await appel<Fiche>(`${lien(f.id)}/soumettre`, 'POST', { revision: f.en_cours!.revision });
    if (fiche) { recevoir(envoyee); setInfo('Envoyée en relecture.'); } else aller(lien(f.id), { replace: true });
  });
  const abandonner = () => {
    const texte = fiche!.en_jeu ? 'Supprimer cette correction ? La version en jeu ne change pas.' : 'Supprimer ce brouillon ? Il sera perdu.';
    if (confirm(texte)) void faire(async () => {
      await appel(`${lien(fiche!.id)}/abandonner`, 'POST', { revision: fiche!.en_cours!.revision });
      aller('/questions');
    });
  };

  const source = sources.find((s) => s.cle === v.source);
  const enCours = fiche?.en_cours;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/questions" className="font-bold text-pen underline">← Questions</Link>
        <h1 className="text-xl">{fiche ? 'Modifier une question' : 'Écrire une question'}</h1>
        {fiche && <Etats f={fiche} />}
      </div>
      {blocage.state === 'blocked' && (
        <div role="alertdialog" aria-label="Modifications non enregistrées" className="sheet sticky top-2 z-20 flex flex-wrap items-center gap-3 border-2 border-corail p-4">
          <p className="font-bold">Tes modifications ne sont pas enregistrées.</p>
          <button type="button" className="btn btn-primary" autoFocus onClick={() => blocage.reset()}>Rester ici</button>
          <button type="button" className="btn btn-paper" onClick={() => blocage.proceed()}>Quitter sans enregistrer</button>
        </div>
      )}
      <Alerte erreur={erreur} />
      {lectureSeule && <p className="rounded-2xl bg-marker-soft px-4 py-3">{fiche?.retiree ? 'Cette question est retirée du jeu.' : `Ce texte est de ${enCours!.auteurs.map((a) => a.nom).join(', ')} : tu peux le lire, pas le modifier.`}</p>}
      {!lectureSeule && fiche?.en_jeu && !enCours && <p className="rounded-2xl bg-pen-light px-4 py-3">Cette question est en jeu. Si tu la modifies, l’ancienne version y reste jusqu’à la publication de la tienne.</p>}
      {!lectureSeule && enCours?.etat === 'a_relire' && <p className="rounded-2xl bg-pen-light px-4 py-3">Elle attend une relecture. Si tu la modifies, il faudra la renvoyer.</p>}

      <div className="grid items-start gap-6 [@media(min-width:900px)]:grid-cols-[1fr_24rem]">
        {/* les touches 1 à 4 répondent dans l'aperçu : elles ne doivent pas l'atteindre quand on écrit */}
        <form className="sheet p-5" onKeyDown={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void sauver(); }}>
          <fieldset disabled={lectureSeule || occupe} className="flex min-w-0 flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Champ label="Matière">
                <select className="field disabled:opacity-60" value={matiere} disabled={!!fiche} onChange={(e) => setMatiere(e.target.value as Matiere)}>
                  {(Object.keys(MATIERES) as Matiere[]).map((m) => <option key={m} value={m}>{MATIERES[m]}</option>)}
                </select>
              </Champ>
              <Champ label="Niveau">
                <select className="field" value={v.niveau} onChange={(e) => modifier({ niveau: Number(e.target.value) })}>
                  {[1, 2, 3].map((n) => <option key={n} value={n}>{NIVEAUX[n]}</option>)}
                </select>
              </Champ>
            </div>
            <Champ label="Question" aide={`${[...v.question.trim()].length} / 140 caractères`}>
              <textarea className="field" rows={2} value={v.question} onChange={(e) => modifier({ question: e.target.value.replace(/\n/g, ' ') })} />
            </Champ>
            <div role="group" aria-label="Réponses" className="flex flex-col gap-2">
              <span className="libelle mb-0">Réponses</span>
              <span className="aide">La première est la bonne ; le jeu mélange l’ordre. 60 caractères au plus.</span>
              {v.choix.map((c, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input className={`field ${i === 0 ? 'border-ok bg-ok-light' : ''}`} value={c} aria-label={i === 0 ? 'Bonne réponse' : `Mauvaise réponse ${i}`}
                    placeholder={i === 0 ? 'Bonne réponse' : `Mauvaise réponse ${i}`}
                    onChange={(e) => modifier({ choix: v.choix.map((x, j) => (j === i ? e.target.value : x)) })} />
                  {i > 3 && <button type="button" className="btn btn-ghost px-3" aria-label={`Enlever la mauvaise réponse ${i}`} onClick={() => modifier({ choix: v.choix.filter((_, j) => j !== i) })}>✕</button>}
                </div>
              ))}
              {v.choix.length < 30 && <button type="button" className="self-start font-bold text-pen underline" onClick={() => modifier({ choix: [...v.choix, ''] })}>Ajouter une mauvaise réponse</button>}
              {v.choix.length > 4 && <span className="aide">Le jeu en tire trois mauvaises au hasard à chaque partie.</span>}
            </div>
            <Champ label="Explication" aide="Une ou deux phrases, affichées après la réponse.">
              <textarea className="field" rows={3} value={v.explication} onChange={(e) => modifier({ explication: e.target.value.replace(/\n/g, ' ') })} />
            </Champ>
            <div>
              <Champ label="Source">
                <select className="field" value={v.source ?? ''} onChange={(e) => modifier({ source: e.target.value || null })}>
                  <option value="">Choisir une source…</option>
                  {sources.map((s) => <option key={s.cle} value={s.cle}>{s.titre}</option>)}
                </select>
              </Champ>
              <p className="mt-1 flex flex-wrap gap-x-4 text-sm">
                {source && <a className="font-bold text-pen underline" href={source.url} target="_blank" rel="noreferrer">Ouvrir la page</a>}
                <button type="button" className="font-bold text-pen underline" onClick={() => setNouvelleSource(true)}>Ajouter une source</button>
              </p>
            </div>
            <Champ label="Valable jusqu’au (facultatif)" aide="Pour un fait qui peut changer, comme un élu ou un horaire. Après cette date, la question n’est plus posée.">
              <input className="field" type="date" value={v.jusqu_au ?? ''} onChange={(e) => modifier({ jusqu_au: e.target.value || null })} />
            </Champ>
          </fieldset>
          {!lectureSeule && (
            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-paper-line pt-4">
              <button type="submit" className="btn btn-paper" disabled={occupe || !change}>Enregistrer le brouillon</button>
              <button type="button" className="btn btn-primary" onClick={() => void soumettre()}
                disabled={occupe || !problemes || problemes.length > 0 || (!change && enCours?.etat !== 'brouillon')}>Envoyer en relecture</button>
              {enCours && <button type="button" className="btn btn-ghost" disabled={occupe} onClick={abandonner}>Supprimer {fiche?.en_jeu ? 'la correction' : 'le brouillon'}</button>}
              <span role="status" className="font-bold text-ok">{info}</span>
            </div>
          )}
        </form>

        <aside className="flex flex-col gap-4 [@media(min-width:900px)]:sticky [@media(min-width:900px)]:top-4">
          <h2 className="text-lg">Dans le jeu</h2>
          <Apercu v={aEnvoyer(v)} titreSource={source?.titre} />
          <section className={`rounded-2xl px-4 py-3 ${problemes?.length === 0 ? 'bg-ok-light' : 'bg-marker-soft'}`} aria-live="polite">
            {problemes === null ? <p>Vérification…</p> : problemes.length === 0 ? <p className="font-bold text-ok">Toutes les règles sont respectées.</p> : (
              <><p className="font-bold">À corriger avant la relecture</p><ul className="list-disc pl-5">{problemes.map((x) => <li key={x}>{x}</li>)}</ul></>
            )}
          </section>
          {fiche?.historique && (
            <section className="text-sm">
              <h2 className="text-base">Versions</h2>
              <ul>{fiche.historique.map((h) => (
                <li key={h.numero}>n° {h.numero}, {ETAT_VERSION[h.etat]}, {h.reprise ? 'reprise du jeu' : `${h.auteurs.map((a) => a.nom).join(', ')}, le ${jourFr(h.maj_le)}`}</li>
              ))}</ul>
              <p className="aide mt-1 break-all">Identifiant : {fiche.id}</p>
            </section>
          )}
        </aside>
      </div>
      {nouvelleSource && <FormSource source={null} onFermer={() => setNouvelleSource(false)}
        onFait={(cle) => { setNouvelleSource(false); modifier({ source: cle }); rechargerSources(); }} />}
    </div>
  );
}
