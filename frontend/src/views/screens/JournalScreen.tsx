import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { EnigmaMap, FogSecret, JournalPage } from '../../models/types';
import { profileService } from '../../services/profileService';
import { useApp } from '../../viewmodels/AppViewModel';
import { useIslands } from '../../viewmodels/useCrewSea';
import { OdileMap } from '../components/OdileMap';
import { ReadAloud } from '../components/ReadAloud';
import { ErrorNote, Screen } from '../components/Screen';
import { Parchment } from '../components/StoryText';
import { TopBar } from '../components/TopBar';

/** Le journal d'Odile Brouillon : les pages trouvées dans les bouteilles, et les morceaux de sa carte. */
export function JournalScreen() {
  const { profileId } = useApp();
  const [data, setData] = useState<EnigmaMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { metiers } = useIslands();
  useEffect(() => {
    if (profileId === null) return;
    profileService.enigmas(profileId).then(setData).catch((e: Error) => setError(e.message));
  }, [profileId]);

  const readable = data?.bouteilles.filter((b) => b.lisible && !b.resolue) ?? [];
  const pages = data?.journal.filter((p) => !p.secret) ?? [];
  const leaves = data?.journal.filter((p) => p.secret) ?? [];
  return (
    <Screen>
      <TopBar title="Le journal d’Odile" back="/moi" fromHistory />
      {error && <ErrorNote message={error} />}
      {data && (
        <div className="flex flex-col gap-5">
          <section className="sheet p-4" aria-labelledby="map-title">
            <h2 id="map-title" className="text-lg">La carte de l’Île Oubliée</h2>
            <p className="text-sm text-ink-soft">
              {data.fragments.trouves >= data.fragments.total
                ? 'La carte est complète ! Au nord-est du phare de l’Île Néon, dans son brouillard : l’Île Oubliée.'
                : `${data.fragments.trouves} morceau${data.fragments.trouves > 1 ? 'x' : ''} sur ${data.fragments.total}. Chaque bouteille d’Odile en rapporte un.`}
            </p>
            {metiers && <div className="mt-3"><OdileMap data={data} metiers={metiers} /></div>}
            {data.ileOubliee.ouverte && (
              <p className="mt-3 rounded-xl bg-marker-soft px-4 py-3 font-bold">
                {data.ileOubliee.resolue && data.ileOubliee.nom
                  ? `🏝️ Son vrai nom : ${data.ileOubliee.nom}. Elle t’attend au nord-est du phare de l’Île Néon.`
                  : '🏝️ L’Île Oubliée est sortie du brouillard ! '}
                {!data.ileOubliee.resolue && <Link to="/monde?ile=developpeur" className="underline">Mettre le cap au nord-est du phare</Link>}
              </p>
            )}
          </section>

          <Secrets secrets={data.secrets} />

          {readable.length > 0 && (
            <p className="rounded-xl bg-marker-soft px-4 py-3 font-bold">
              🍾 {readable.length === 1 ? 'Une bouteille t’attend' : `${readable.length} bouteilles t’attendent`} en mer :{' '}
              {readable.map((b) => `${b.membre.icone} ${b.membre.nom.split(',')[0]}`).join(', ')} {readable.length === 1 ? 'sait la lire' : 'savent les lire'}.{' '}
              <Link to="/monde" className="underline">Aller sur la carte</Link>
            </p>
          )}

          {pages.length === 0 ? (
            <p className="text-ink-soft">
              Le journal est encore vide. Des bouteilles dérivent dans l’archipel : chaque membre d’équipage sait en lire une.
            </p>
          ) : (
            <Pages pages={pages} />
          )}
          {leaves.length > 0 && (
            <>
              <h2 className="text-lg">Les feuilles volantes</h2>
              <Pages pages={leaves} />
            </>
          )}
        </div>
      )}
    </Screen>
  );
}

function Pages({ pages }: { pages: JournalPage[] }) {
  return (
    <>
      {pages.map((page) => (
        <Parchment key={page.id} title={page.titre} text={page.texte}>
          <div className="mt-2 flex justify-end"><ReadAloud text={page.texte} /></div>
        </Parchment>
      ))}
    </>
  );
}

/** Les secrets du brouillard : ce qu'il faudra pour aborder l'Île Oubliée. Chacun se lit à deux. */
function Secrets({ secrets }: { secrets: FogSecret[] }) {
  if (secrets.length === 0) return null;
  const found = secrets.filter((s) => s.trouve).length;
  return (
    <section className="sheet p-4" aria-labelledby="secrets-title">
      <h2 id="secrets-title" className="text-lg">Les secrets du brouillard</h2>
      <p className="text-sm text-ink-soft">
        {found} sur {secrets.length}. Ils sont dans les bouteilles à deux bouchons : il faut deux membres d’équipage pour les lire.
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {secrets.map((s) => (
          <li key={s.id} className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 ${s.trouve ? 'border-marker bg-marker-soft' : 'border-dashed border-ink/30'}`}>
            <span className={`text-3xl ${s.trouve ? '' : 'opacity-40 grayscale'}`} aria-hidden>{s.trouve ? s.icone : '🔒'}</span>
            <span className="min-w-0">
              <span className="block font-bold">{s.trouve ? s.nom : 'Un secret à découvrir'}</span>
              <span className="block text-sm text-ink-soft">
                {s.membres.map((m) => `${m.icone} ${m.nom.split(',')[0]}`).join(' et ')}
                {s.trouve ? '' : ' le liront ensemble'}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
