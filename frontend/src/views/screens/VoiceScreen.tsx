import { PACES, type Voice } from '../../services/speech';
import { useVoiceVM } from '../../viewmodels/useVoiceVM';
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
        <p className="sheet mt-4 p-4">
          Aucune voix française sur cet appareil. Ajoute-en une dans les réglages de l’appareil
          (Synthèse vocale ou Lecture vocale), puis reviens ici.
        </p>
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
        </>
      )}
    </Screen>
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
