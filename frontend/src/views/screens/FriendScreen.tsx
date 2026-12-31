import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AVENTURE, BATEAUX, MATHS } from '../../features';
import type { PlayerStats } from '../../models/types';
import { lastPlayed, useFriendVM } from '../../viewmodels/useFriendsVM';
import { BoatPreview } from '../components/BoatPreview';
import { ErrorNote, Screen } from '../components/Screen';
import { TopBar } from '../components/TopBar';

interface Row { aventure?: boolean; maths?: boolean; icon: string; label: string; value: (p: PlayerStats) => number; show?: (p: PlayerStats) => string }

// ce qu'on compare : que des choses qui montent quand on joue
const ROWS: Row[] = [
  { icon: '🎖️', label: 'Niveau', value: (p) => p.level },
  { aventure: true, icon: '⭐', label: 'Étoiles des îles', value: (p) => p.etoilesIles },
  { aventure: true, icon: '🧑‍✈️', label: 'Équipage', value: (p) => p.equipage.length, show: (p) => `${p.equipage.length} / ${p.equipageTotal}` },
  { aventure: true, icon: '🗺️', label: 'Carte d’Odile', value: (p) => p.carte.trouves, show: (p) => `${p.carte.trouves} / ${p.carte.total}` },
  { aventure: true, icon: '🔮', label: 'Secrets du brouillard', value: (p) => p.secrets.trouves, show: (p) => `${p.secrets.trouves} / ${p.secrets.total}` },
  { icon: '🎓', label: 'Étoiles des notions', value: (p) => p.notions },
  { icon: '🍾', label: 'Série du défi du jour', value: (p) => p.defi.serie, show: (p) => `${p.defi.serie} j` },
  { icon: '⚔️', label: 'Parties gagnées', value: (p) => p.duels.gagnes },
  { maths: true, icon: '⚡', label: 'Record du défi chrono', value: (p) => p.chrono },
  { icon: '🏅', label: 'Badges', value: (p) => p.badges.length },
];

/** La fiche d'un ami : son bateau, son équipage, ses badges, et ses stats à côté des miennes. */
export function FriendScreen() {
  const { id = '' } = useParams<{ id: string }>();
  const vm = useFriendVM(Number(id));
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const ami = vm.stats?.ami;
  const moi = vm.stats?.moi;

  return (
    <Screen>
      <TopBar title={ami ? <>{ami.avatar} {ami.pseudo}</> : 'Mon ami'} back="/amis" fromHistory />
      {vm.error && <ErrorNote message={vm.error} action={<Link className="btn btn-paper self-start" to="/amis">Mes amis</Link>} />}
      {ami && moi && (
        <div className="flex flex-col gap-5">
          <section className="sheet flex flex-col items-center gap-1 p-4 text-center">
            {BATEAUX
              ? <BoatPreview paint={ami.bateau} size={220} label={`Le bateau de ${ami.pseudo}`} />
              : <span className="mb-1 flex h-24 w-24 items-center justify-center rounded-3xl bg-marker text-6xl" aria-hidden>{ami.avatar}</span>}
            <p className="font-display text-2xl font-extrabold">{ami.pseudo}</p>
            <p className="text-ink-soft">Niveau {ami.level} · {lastPlayed(ami.dernierJeu)}</p>
            {AVENTURE && ami.equipage.length > 0 && (
              <p className="mt-1 text-2xl" aria-label={`${ami.equipage.length} membres d’équipage à bord`}>{ami.equipage.map((c) => c.icone).join(' ')}</p>
            )}
          </section>

          <Link to={`/defi/nouveau/${ami.id}`} className="btn btn-primary">⚔️ Défier {ami.pseudo}</Link>
          <p className="-mt-3 text-center text-sm text-ink-soft">Pas besoin d’être connectés en même temps : {ami.pseudo} jouera {BATEAUX ? 'contre ton bateau fantôme' : 'plus tard, avec les mêmes questions'}.</p>

          <section aria-labelledby="compare-title">
            <h2 id="compare-title" className="mb-2 text-lg">{ami.pseudo} et toi</h2>
            <table className="w-full border-separate border-spacing-y-1 text-left">
              <thead>
                <tr className="text-sm text-ink-soft">
                  <th scope="col" className="font-normal"><span className="sr-only">Quoi</span></th>
                  <th scope="col" className="w-20 text-center font-bold sm:w-28"><span aria-hidden>{ami.avatar}</span> <span className="block truncate">{ami.pseudo}</span></th>
                  <th scope="col" className="w-20 text-center font-bold sm:w-28"><span aria-hidden>{moi.avatar}</span> <span className="block">Toi</span></th>
                </tr>
              </thead>
              <tbody>
                {ROWS.filter((r) => (AVENTURE || !r.aventure) && (MATHS || !r.maths)).map((r) => {
                  const a = r.value(ami);
                  const m = r.value(moi);
                  const cell = (p: PlayerStats, ahead: boolean) => (
                    <td className={`rounded-lg px-1 py-2 text-center tabular-nums ${ahead ? 'bg-marker-soft font-extrabold' : ''}`}>
                      {r.show ? r.show(p) : r.value(p)}
                    </td>
                  );
                  return (
                    <tr key={r.label} className="bg-white">
                      <th scope="row" className="rounded-l-lg py-2 pl-2 font-bold"><span aria-hidden>{r.icon}</span> {r.label}</th>
                      {cell(ami, a > m)}
                      {cell(moi, m > a)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          {ami.badges.length > 0 && (
            <section aria-labelledby="badges-title">
              <h2 id="badges-title" className="mb-2 text-lg">Les badges de {ami.pseudo}</h2>
              <ul className="flex flex-wrap gap-2">
                {ami.badges.map((b) => (
                  <li key={b.label} className="tag bg-white"><span aria-hidden>{b.icon}</span> {b.label}</li>
                ))}
              </ul>
            </section>
          )}

          <div className="flex justify-center">
            {confirm ? (
              <div className="sheet flex flex-col items-center gap-2 p-3 text-center">
                <p className="font-bold">Retirer {ami.pseudo} de tes amis ?</p>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-paper" onClick={() => setConfirm(false)}>Non</button>
                  <button type="button" className="btn btn-paper text-redpen" onClick={() => void vm.remove().then(() => navigate('/amis'))}>Oui, retirer</button>
                </div>
              </div>
            ) : (
              <button type="button" className="text-sm text-ink-soft underline" onClick={() => setConfirm(true)}>Retirer de mes amis</button>
            )}
          </div>
        </div>
      )}
    </Screen>
  );
}
