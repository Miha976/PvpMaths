import { Link } from 'react-router-dom';
import { MENUS } from '../../features';
import { isNative } from '../../services/serverConfig';
import { useProfilesVM } from '../../viewmodels/useProfilesVM';
import { Maki } from '../components/Lagon';
import { InstallCard } from '../components/InstallCard';
import { ErrorNote, Screen } from '../components/Screen';

export function ProfilesScreen() {
  const vm = useProfilesVM();
  return (
    <Screen>
      <header className="flex items-center justify-between pt-6">
        <h1 className="flex items-center gap-3 text-3xl sm:text-4xl">
          <Maki className="h-16 w-16" />
          <span>Pvp<span className="marker">Maths</span></span>
        </h1>
        {(MENUS.reglages || isNative) && <Link to="/settings" className="btn btn-ghost text-base" aria-label="Réglages du serveur">
          ⚙️ Réglages
        </Link>}
      </header>

      <h2 className="mt-8 text-2xl">Qui joue ?</h2>
      {vm.error && (
        <div className="mt-4">
          <ErrorNote message={vm.error} action={<button className="btn btn-paper self-start" onClick={vm.reload}>Réessayer</button>} />
        </div>
      )}
      {vm.loading && vm.profiles.length === 0 ? (
        <p className="mt-4 text-ink-soft">Chargement des profils…</p>
      ) : vm.profiles.length === 0 ? (
        <p className="mt-3 text-ink-soft">
          Aucun profil sur cet appareil pour l’instant : crée le tien juste en dessous.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {vm.profiles.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => void vm.choose(p)}
                className="sheet flex w-full flex-col items-center gap-1 px-3 py-4 transition-transform active:translate-y-1"
              >
                <span className="text-5xl" aria-hidden>{p.avatar}</span>
                <span className="max-w-full truncate font-display text-xl font-bold">{p.pseudo}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Link to="/ecran" className="sheet mt-8 hidden items-center gap-4 p-4 lg:flex">
        <span className="text-4xl" aria-hidden>📺</span>
        <span><strong className="font-display text-xl">Diffuser une partie sur cet écran</strong><br />Les joueurs répondent avec leur téléphone.</span>
      </Link>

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
                  vm.avatar === a ? 'border-marker bg-marker' : 'border-paper-line bg-white'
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

      {vm.publicMode && (
        <form
          className="mt-6 flex flex-col gap-3 rounded-note border-2 border-dashed border-ink/30 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void vm.importProfile();
          }}
        >
          <h2 className="text-xl">J’ai déjà un profil sur un autre appareil</h2>
          <p className="text-ink-soft">
            Sur l’autre appareil, ouvre « {MENUS.progression ? 'Ma progression' : 'Moi'} » : scanne le QR code avec cet appareil, ou recopie le code ici.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              className="field flex-1 font-display text-xl uppercase tracking-wider"
              value={vm.importCode}
              onChange={(e) => vm.setImportCode(e.target.value)}
              placeholder="42-K7PQ-M3XZ-9ABC"
              aria-label="Code de profil"
              autoCapitalize="characters"
              autoComplete="off"
            />
            <button type="submit" className="btn btn-paper" disabled={vm.importing || vm.importCode.length < 12}>
              {vm.importing ? 'Vérification…' : 'Récupérer mon profil'}
            </button>
          </div>
        </form>
      )}

      <InstallCard />
    </Screen>
  );
}
