import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { EnigmaMap } from '../../models/types';
import { profileService } from '../../services/profileService';
import { useApp } from '../../viewmodels/AppViewModel';
import { ReadAloud } from '../components/ReadAloud';
import { ErrorNote, Screen } from '../components/Screen';
import { Parchment } from '../components/StoryText';
import { TopBar } from '../components/TopBar';

/** Le journal d'Odile Brouillon : les pages trouvées dans les bouteilles, et les morceaux de sa carte. */
export function JournalScreen() {
  const { profileId } = useApp();
  const [data, setData] = useState<EnigmaMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (profileId === null) return;
    profileService.enigmas(profileId).then(setData).catch((e: Error) => setError(e.message));
  }, [profileId]);

  const readable = data?.bouteilles.filter((b) => b.lisible && !b.resolue) ?? [];
  return (
    <Screen>
      <TopBar title="Le journal d’Odile" back="/moi" fromHistory />
      {error && <ErrorNote message={error} />}
      {data && (
        <div className="flex flex-col gap-5">
          <section className="sheet p-4" aria-labelledby="map-title">
            <h2 id="map-title" className="text-lg">La carte de l’Île Oubliée</h2>
            <p className="text-sm text-ink-soft">
              {data.fragments.trouves} morceau{data.fragments.trouves > 1 ? 'x' : ''} sur {data.fragments.total}. Chaque bouteille résolue en rapporte un.
            </p>
            <div className="mt-3 grid grid-cols-5 gap-1" aria-hidden>
              {Array.from({ length: data.fragments.total }, (_, i) => (
                <span key={i} className={`flex aspect-[4/3] items-center justify-center rounded border-2 text-xl ${i < data.fragments.trouves ? 'border-ink bg-[#f3e6c4]' : 'border-dashed border-ink/25'}`}>
                  {i < data.fragments.trouves ? '🗺️' : ''}
                </span>
              ))}
            </div>
          </section>

          {readable.length > 0 && (
            <p className="rounded-xl bg-marker-soft px-4 py-3 font-bold">
              🍾 {readable.length === 1 ? 'Une bouteille t’attend' : `${readable.length} bouteilles t’attendent`} en mer :{' '}
              {readable.map((b) => `${b.membre.icone} ${b.membre.nom.split(',')[0]}`).join(', ')} {readable.length === 1 ? 'sait la lire' : 'savent les lire'}.{' '}
              <Link to="/monde" className="underline">Aller sur la carte</Link>
            </p>
          )}

          {data.journal.length === 0 ? (
            <p className="text-ink-soft">
              Le journal est encore vide. Des bouteilles dérivent dans l’archipel : chaque membre d’équipage sait en lire une.
            </p>
          ) : (
            data.journal.map((page) => (
              <Parchment key={page.id} title={page.titre} text={page.texte}>
                <div className="mt-2 flex justify-end"><ReadAloud text={page.texte} /></div>
              </Parchment>
            ))
          )}
        </div>
      )}
    </Screen>
  );
}
