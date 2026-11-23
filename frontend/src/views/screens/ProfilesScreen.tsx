import { Link } from 'react-router-dom';
import { useProfilesVM } from '../../viewmodels/useProfilesVM';
import { ErrorNote, Screen } from '../components/Screen';

export function ProfilesScreen() {
  const vm = useProfilesVM();
  return (
    <Screen>
      <header className="flex items-center justify-between pt-6">
        <h1 className="text-3xl sm:text-4xl">
          Pvp<span className="marker">Maths</span>
        </h1>
        <Link to="/settings" className="btn btn-ghost text-base" aria-label="Réglages du serveur">
          ⚙️ Réglages
        </Link>
      </header>

      <h2 className="mt-8 text-2xl">Qui joue ?</h2>
      {vm.error && (
        <div className="mt-4">
          <ErrorNote message={vm.error} action={<button className="btn btn-paper self-start" onClick={vm.reload}>Réessayer</button>} />
        </div>
      )}
      {vm.loading ? (
        <p className="mt-4 text-ink-soft">Chargement des profils…</p>
      ) : vm.profiles.length === 0 ? (
        <p className="mt-3 text-ink-soft">Aucun profil pour l’instant : crée le premier juste en dessous.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {vm.profiles.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => vm.choose(p.id)}
                className="sheet flex w-full flex-col items-center gap-1 px-3 py-4 transition-transform active:translate-y-1"
              >
                <span className="text-5xl" aria-hidden>{p.avatar}</span>
                <span className="max-w-full truncate font-display text-xl font-bold">{p.pseudo}</span>
                <span className="tag">Niveau {p.level}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="sheet mt-8 flex flex-col gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (vm.canCreate) void vm.create();
        }}
      >
        <h2 className="text-xl">Nouveau joueur</h2>
        <label className="flex flex-col gap-2">
          <span className="font-bold">Ton pseudo</span>
          <input
            className="field"
            value={vm.pseudo}
            onChange={(e) => vm.setPseudo(e.target.value)}
            maxLength={20}
            placeholder="Par exemple : Anli"
            autoComplete="off"
          />
        </label>
        <fieldset>
          <legend className="mb-2 font-bold">Ton avatar</legend>
          <div className="flex flex-wrap gap-2">
            {vm.avatars.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => vm.setAvatar(a)}
                aria-pressed={vm.avatar === a}
                aria-label={`Avatar ${a}`}
                className={`flex h-14 w-14 items-center justify-center rounded-2xl border-2 text-3xl ${
                  vm.avatar === a ? 'border-ink bg-marker' : 'border-paper-line bg-white'
                }`}
              >
                {a}
              </button>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="btn btn-primary self-start" disabled={!vm.canCreate}>
          {vm.creating ? 'Création…' : 'Créer mon profil'}
        </button>
      </form>
    </Screen>
  );
}
