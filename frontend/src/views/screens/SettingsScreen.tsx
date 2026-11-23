import { useApp } from '../../viewmodels/AppViewModel';
import { useServerSettingsVM } from '../../viewmodels/useServerSettingsVM';
import { Screen } from '../components/Screen';
import { TopBar } from '../components/TopBar';

export function SettingsScreen() {
  const vm = useServerSettingsVM();
  const { needsServer } = useApp();
  return (
    <Screen>
      <TopBar title="Réglages" back={needsServer ? false : '/'} />
      <section className="sheet flex flex-col gap-4 p-5 sm:p-6">
        <h2 className="text-2xl">Serveur de la maison</h2>
        <p>
          PvpMaths enregistre les profils et organise les duels sur un ordinateur de la maison.
          Lance-le avec <code className="rounded bg-paper px-1.5 py-0.5">python run.py</code> : il affiche l’adresse à recopier ici.
        </p>
        {!vm.isNative && (
          <p className="rounded-xl bg-pen-light px-4 py-3 text-pen-dark">
            Tu utilises la version navigateur : elle se connecte automatiquement au serveur qui l’affiche. Laisse ce champ vide.
          </p>
        )}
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
