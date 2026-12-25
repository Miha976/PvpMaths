import { BATEAUX } from '../../features';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useJoinVM } from '../../viewmodels/useJoinVM';
import { ErrorNote, Screen } from '../components/Screen';
import { TopBar } from '../components/TopBar';

/** Ouvert depuis le QR code ou le lien d'un profil : ajouter ce profil sur cet appareil. */
export function JoinScreen() {
  const [params] = useSearchParams();
  const vm = useJoinVM(params.get('code'));
  // profil ajouté (ou déjà actif) : on quitte cette adresse, qui contient le code secret
  if (vm.alreadyActive) return <Navigate to="/" replace />;
  return (
    <Screen>
      <TopBar title="Retrouver mon profil" />
      {vm.error ? (
        <ErrorNote message={vm.error} action={<Link to="/" className="btn btn-paper self-start">Retour</Link>} />
      ) : !vm.profile ? (
        <p className="sheet p-5 text-lg" role="status">Vérification du code…</p>
      ) : (
        <section className="sheet pop-in flex flex-col items-center gap-4 p-6 text-center">
          <span className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-ink bg-marker-soft text-6xl" aria-hidden>
            {vm.profile.avatar}
          </span>
          <h2 className="font-display text-3xl font-extrabold">{vm.profile.pseudo}</h2>
          <p className="text-ink-soft">
            Niveau {vm.profile.level} · {vm.profile.xp} XP. {BATEAUX ? 'Ta progression et ton bateau t’attendent' : 'Ta progression t’attend'} sur cet appareil.
          </p>
          <button type="button" className="btn btn-primary text-xl" onClick={() => void vm.join()} disabled={vm.joining} autoFocus>
            {vm.joining ? 'Un instant…' : `C’est moi, je joue avec ${vm.profile.pseudo}`}
          </button>
          <Link to="/" replace className="font-bold text-pen-dark underline">Ce n’est pas moi</Link>
        </section>
      )}
    </Screen>
  );
}
