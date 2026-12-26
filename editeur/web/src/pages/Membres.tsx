import { useState } from 'react';
import { appel, ErreurApi, type Membre, type Role } from '../api';
import { Alerte, Attente, Champ, useDonnees } from '../commun';

const ROLES: Record<Role, string> = { auteur: 'Auteur : écrit', relecteur: 'Relecteur : écrit et relit', admin: 'Admin : fait tout' };

function ChoixRole({ value, onChange, label }: { value: Role; onChange: (r: Role) => void; label?: string }) {
  return (
    <select className="field" aria-label={label} value={value} onChange={(e) => onChange(e.target.value as Role)}>
      {(Object.keys(ROLES) as Role[]).map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}
    </select>
  );
}

export function Membres() {
  const { donnees, setDonnees, erreur } = useDonnees<Membre[]>('/membres');
  const [refus, setRefus] = useState<ErreurApi | null>(null);
  const [n, setN] = useState({ nom: '', email: '', role: 'relecteur' as Role });
  if (erreur) return <Alerte erreur={erreur} />;
  if (!donnees) return <Attente />;
  const envoyer = async (chemin: string, methode: string, data: unknown) => {
    setRefus(null);
    try { setDonnees(await appel<Membre[]>(chemin, methode, data)); return true; } catch (e) { setRefus(e as ErreurApi); return false; }
  };
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl">Membres</h1>
      <p>Seules ces adresses peuvent entrer dans l’outil. Personne ne peut valider une question qu’il a écrite, même un admin.</p>
      <Alerte erreur={refus} />
      <form className="sheet grid items-end gap-3 p-4 sm:grid-cols-[1fr_1fr_1fr_auto]" onSubmit={async (e) => {
        e.preventDefault();
        if (await envoyer('/membres', 'POST', n)) setN({ nom: '', email: '', role: 'relecteur' });
      }}>
        <Champ label="Prénom"><input className="field" required value={n.nom} onChange={(e) => setN({ ...n, nom: e.target.value })} /></Champ>
        <Champ label="E-mail"><input className="field" type="email" required value={n.email} onChange={(e) => setN({ ...n, email: e.target.value })} /></Champ>
        <Champ label="Rôle"><ChoixRole value={n.role} onChange={(role) => setN({ ...n, role })} /></Champ>
        <button type="submit" className="btn btn-primary">Ajouter</button>
      </form>
      <ul className="sheet divide-y divide-paper-line">
        {donnees.map((m) => (
          <li key={m.id} className="grid items-center gap-3 px-4 py-3 sm:grid-cols-[1fr_16rem_auto]">
            <span className={`min-w-0 break-words ${m.actif ? '' : 'opacity-60'}`}><b>{m.nom}</b><span className="aide block">{m.email}{!m.actif && ' · accès coupé'}</span></span>
            <ChoixRole label={`Rôle de ${m.nom}`} value={m.role} onChange={(role) => void envoyer(`/membres/${m.id}`, 'PUT', { ...m, role })} />
            <button type="button" className="btn btn-ghost" onClick={() => void envoyer(`/membres/${m.id}`, 'PUT', { ...m, actif: !m.actif })}>{m.actif ? 'Couper l’accès' : 'Rétablir l’accès'}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
