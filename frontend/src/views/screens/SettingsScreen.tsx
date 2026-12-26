import { useApp } from '../../viewmodels/AppViewModel';
import { useServerSettingsVM } from '../../viewmodels/useServerSettingsVM';
import { Screen } from '../components/Screen';
import { TopBar } from '../components/TopBar';

export function SettingsScreen() {
  const vm = useServerSettingsVM();
  const { needsServer } = useApp();
  return (
    <Screen>
      <TopBar title="Réglages" back={needsServer ? false : '/moi'} fromHistory />
      <section className="sheet flex flex-col gap-4 p-5 sm:p-6">
        <h2 className="text-2xl">Serveur de la maison</h2>
        <p>
          AnliQuiz enregistre les profils et organise les duels sur un ordinateur de la maison, lancé avec{' '}
          <code className="rounded bg-paper px-1.5 py-0.5">python run.py</code>.
        </p>

        {vm.discovery ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-xl">Serveurs trouvés sur ce réseau</h3>
              <button type="button" className="btn btn-paper min-h-0 py-2 text-base" disabled={vm.searching} onClick={() => void vm.search()}>
                {vm.searching ? 'Recherche…' : 'Relancer'}
              </button>
            </div>
            {vm.found.length > 0 && (
              <ul className="flex flex-col gap-2">
                {vm.found.map((s) => (
                  <li key={s.url}>
                    <button
                      type="button"
                      onClick={() => void vm.choose(s)}
                      className={`flex w-full items-center gap-3 rounded-xl border-2 px-4 py-3 text-left ${
                        s.url === vm.current ? 'border-marker bg-marker-soft' : 'border-ink/20 bg-white'
                      }`}
                    >
                      <span className="text-2xl" aria-hidden>🖥️</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">{s.name}</span>
                        <span className="text-sm text-ink-soft">{s.url}</span>
                      </span>
                      <span className="font-bold text-pen-dark">{s.url === vm.current ? 'Utilisé' : 'Utiliser'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {vm.searching && vm.found.length === 0 && (
              <p className="text-ink-soft" aria-live="polite">Je cherche le serveur sur le réseau, ça prend quelques secondes…</p>
            )}
            {vm.searched && !vm.searching && vm.found.length === 0 && (
              <p className="rounded-xl bg-redpen-light px-4 py-3 text-redpen" role="status">
                Aucun serveur trouvé. Vérifie que <strong>python run.py</strong> tourne sur l’ordinateur et que le téléphone
                est sur le même Wi-Fi ou partage de connexion. Tu peux aussi saisir l’adresse à la main.
              </p>
            )}
          </div>
        ) : (
          <p className="rounded-xl bg-pen-light px-4 py-3 text-pen-dark">
            Tu utilises la version navigateur : elle se connecte automatiquement au serveur qui l’affiche. Laisse ce champ vide.
          </p>
        )}

        <h3 className="text-xl">Saisir l’adresse à la main</h3>
        <form
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void vm.testAndSave();
          }}
        >
          <input
            className="field flex-1"
            value={vm.draft}
            onChange={(e) => vm.setDraft(e.target.value)}
            placeholder="192.168.1.20:5000"
            inputMode="url"
            autoCapitalize="none"
            autoComplete="off"
            aria-label="Adresse du serveur"
          />
          <button className="btn btn-primary" disabled={vm.status === 'testing'}>
            {vm.status === 'testing' ? 'Test…' : 'Tester et enregistrer'}
          </button>
        </form>
        {vm.message && (
          <p className={`font-bold ${vm.status === 'ok' ? 'text-ok' : 'text-redpen'}`} role="status">{vm.message}</p>
        )}
      </section>
    </Screen>
  );
}
