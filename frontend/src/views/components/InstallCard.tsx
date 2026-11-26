import { useInstallVM } from '../../viewmodels/useInstallVM';

/** Propose d'ajouter PvpMaths à l'écran d'accueil (PWA), quand le navigateur le permet. */
export function InstallCard() {
  const vm = useInstallVM();
  if (vm.hidden) return null;
  return (
    <section className="mt-6 flex flex-col gap-3 rounded-note bg-marker-soft p-5 sm:flex-row sm:items-center">
      <span className="text-4xl" aria-hidden>📲</span>
      <div className="flex-1">
        <h2 className="text-xl">Installer PvpMaths</h2>
        <p className="text-ink-soft">
          {vm.canPrompt
            ? 'Ajoute l’app à ton écran d’accueil : elle s’ouvre comme une vraie application, sans navigateur.'
            : 'Sur iPhone ou iPad : touche le bouton Partager, puis « Sur l’écran d’accueil ».'}
        </p>
      </div>
      {vm.canPrompt && (
        <button type="button" className="btn btn-primary" onClick={() => void vm.install()}>
          Installer
        </button>
      )}
    </section>
  );
}
