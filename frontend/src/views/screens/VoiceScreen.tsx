import { PACES, type Voice } from '../../services/speech';
import { useVoiceVM, type Download } from '../../viewmodels/useVoiceVM';
import { Screen } from '../components/Screen';
import { TopBar } from '../components/TopBar';

/** Choisir la voix qui lit les énoncés à voix haute (bouton 🔈 des questions). */
export function VoiceScreen() {
  const vm = useVoiceVM();
  const current = vm.settings.voice;
  const known = !!vm.voices?.some((v) => v.id === current);

  return (
    <Screen>
      <TopBar title="Voix de lecture" back="/moi" fromHistory />
      <p className="text-ink-soft">
        Quand tu touches 🔈 dans une question, cette voix te lit l’énoncé. Écoute-les et garde celle que tu préfères.
      </p>

      {!vm.available ? (
        <p className="sheet mt-4 p-4">Cet appareil ne sait pas lire à voix haute.</p>
      ) : !vm.voices ? (
        <p className="mt-4 text-ink-soft">Je cherche les voix…</p>
      ) : vm.voices.length === 0 ? (
        <>
          <p className="sheet mt-4 p-4">
            Aucune voix française sur cet appareil{vm.natural.length ? ' pour l’instant' : ''}. Ajoute-en une dans les réglages de l’appareil
            (Synthèse vocale ou Lecture vocale){vm.natural.length ? ', ou télécharge une voix naturelle ci-dessous' : ', puis reviens ici'}.
          </p>
          <NaturalVoices vm={vm} />
        </>
      ) : (
        <>
          <section className="mt-5" aria-labelledby="pace-title">
            <h2 id="pace-title" className="mb-2 text-lg">Vitesse</h2>
            <div className="flex gap-2" role="radiogroup" aria-labelledby="pace-title">
              {PACES.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  role="radio"
                  aria-checked={vm.settings.pace === p.key}
                  className={`btn flex-1 whitespace-nowrap px-2 ${vm.settings.pace === p.key ? 'btn-marker' : 'btn-paper'}`}
                  onClick={() => vm.setPace(p.key)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </section>

          <section className="mt-6" aria-labelledby="voices-title">
            <h2 id="voices-title" className="mb-2 text-lg">Voix</h2>
            <ul className="flex flex-col gap-2" role="radiogroup" aria-labelledby="voices-title">
              <VoiceRow
                label="Automatique"
                detail={vm.best ? `La plus naturelle de l’appareil (aujourd’hui : ${vm.best.label})` : 'La plus naturelle de l’appareil'}
                selected={!current || !known}
                playing={vm.playing === 'auto'}
                onChoose={() => vm.choose(null)}
                onListen={() => vm.listen(null)}
              />
              {vm.voices.map((v) => (
                <VoiceRow
                  key={v.id}
                  label={v.label}
                  detail={v.detail}
                  natural={v.natural}
                  selected={current === v.id}
                  playing={vm.playing === v.id}
                  onChoose={() => vm.choose(v.id)}
                  onListen={() => vm.listen(v.id)}
                />
              ))}
            </ul>
            {vm.voices.some((v: Voice) => !v.offline) && (
              <p className="mt-3 text-sm text-ink-soft">
                Les voix « en ligne » sont souvent les plus naturelles, mais demandent Internet. Sans réseau, la meilleure voix hors ligne prend le relais.
              </p>
            )}
          </section>

          <NaturalVoices vm={vm} />
        </>
      )}
    </Screen>
  );
}

/** Les voix Piper : bien plus naturelles, à télécharger une fois (≈ 60 Mo) puis utilisables sans Internet. */
function NaturalVoices({ vm }: { vm: ReturnType<typeof useVoiceVM> }) {
  if (!vm.natural.length) return null;
  return (
    <section className="mt-6" aria-labelledby="natural-title">
      <h2 id="natural-title" className="mb-1 text-lg">Voix naturelles à télécharger</h2>
      <p className="mb-2 text-sm text-ink-soft">
        Des voix qui sonnent presque comme une vraie personne. À télécharger une seule fois (avec le Wi-Fi, c’est mieux),
        ensuite elles marchent même sans Internet.
      </p>
      <ul className="flex flex-col gap-2">
        {vm.natural.map((v) => (
          <li key={v.key} className="flex flex-wrap items-center gap-2 rounded-note border-2 border-paper-line bg-white p-2 pl-3">
            <span className="min-w-0 flex-1">
              <span className="block font-bold leading-tight">{v.label} ✨</span>
              <span className="block text-sm text-ink-soft">
                {v.detail} · {v.stored ? 'sur l’appareil' : `${Math.round(v.bytes / 1e6)} Mo`}
              </span>
            </span>
            {v.stored ? (
              <button type="button" className="btn btn-paper h-11 min-h-0 shrink-0 px-3" onClick={() => void vm.remove(v.key)} aria-label={`Supprimer la voix ${v.label}`}>
                🗑<span className="hidden sm:inline"> Supprimer</span>
              </button>
            ) : v.download && 'progress' in v.download ? (
              <Progress d={v.download} label={v.label} onCancel={() => vm.cancel(v.key)} />
            ) : (
              <button type="button" className="btn btn-marker h-11 min-h-0 shrink-0 px-3" onClick={() => void vm.download(v.key)}>
                ⬇ Télécharger
              </button>
            )}
            {v.download && 'error' in v.download && <p className="w-full text-sm text-redpen" role="alert">{v.download.error}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Progress({ d, label, onCancel }: { d: Extract<Download, { progress: number }>; label: string; onCancel: () => void }) {
  const pct = Math.round(d.progress * 100);
  return (
    <span className="flex shrink-0 items-center gap-2">
      <span className="h-3 w-24 overflow-hidden rounded-full border-2 border-ink bg-white" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Téléchargement de ${label}`}>
        <span className="block h-full bg-marker" style={{ width: `${pct}%` }} />
      </span>
      <span className="w-10 text-right text-sm tabular-nums">{pct} %</span>
      <button type="button" className="btn btn-paper h-11 min-h-0 px-3" onClick={onCancel} aria-label={`Annuler le téléchargement de ${label}`}>✕</button>
    </span>
  );
}

function VoiceRow({ label, detail, natural, selected, playing, onChoose, onListen }: {
  label: string;
  detail: string;
  natural?: boolean;
  selected: boolean;
  playing: boolean;
  onChoose: () => void;
  onListen: () => void;
}) {
  return (
    <li className={`flex items-center gap-2 rounded-note border-2 p-2 pl-3 ${selected ? 'border-ink bg-marker-soft' : 'border-paper-line bg-white'}`}>
      <button type="button" role="radio" aria-checked={selected} className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left" onClick={onChoose}>
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-ink ${selected ? 'bg-ink' : 'bg-white'}`} aria-hidden>
          {selected && <span className="h-2 w-2 rounded-full bg-white" />}
        </span>
        <span className="min-w-0">
          <span className="block font-bold leading-tight">{label}{natural ? ' ✨' : ''}</span>
          <span className="block text-sm text-ink-soft">{detail}</span>
        </span>
      </button>
      <button
        type="button"
        className={`btn h-11 min-h-0 shrink-0 px-3 ${playing ? 'btn-marker' : 'btn-paper'}`}
        onClick={onListen}
        aria-label={playing ? `Arrêter ${label}` : `Écouter ${label}`}
      >
        {playing ? '⏹' : '▶'}<span className="hidden sm:inline">{playing ? ' Stop' : ' Écouter'}</span>
      </button>
    </li>
  );
}
