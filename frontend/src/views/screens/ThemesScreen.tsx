import { CASSE_TETES } from '../../features';
import { CULTURE, SKILL_LABELS } from '../../models/catalog';
import type { CultureKey } from '../../models/types';
import { useApp } from '../../viewmodels/AppViewModel';
import { ModeCard } from '../components/ModeCard';
import { Screen } from '../components/Screen';

/** Ce qu'on trouve dans chaque thème, en quelques mots. */
const ABOUT: Record<CultureKey, { text: string; tone: string }> = {
  geographie: { text: 'Le lagon, les îles, le relief, le climat et la nature.', tone: 'bg-[#BDEBEA]' },
  lieux: { text: 'Villages, communes, plages et sites à reconnaître.', tone: 'bg-marker' },
  histoire: { text: 'Des premiers habitants à aujourd’hui, et l’histoire politique.', tone: 'bg-pen text-white' },
  decouvertes: { text: 'Le volcan, le corail, l’ylang-ylang… et quelques calculs.', tone: 'bg-marker-soft' },
};

/** Onglet « Thèmes » : 10 questions sur un thème de Mayotte, ou tous mélangés. */
export function ThemesScreen() {
  const { profile } = useApp();
  if (!profile) return <Screen><p className="pt-10 text-ink-soft">Chargement…</p></Screen>;

  return (
    <Screen wide>
      <h1 className="pt-5 text-2xl sm:pt-6 sm:text-3xl">Thèmes</h1>
      <p className="mt-1 text-ink-soft">10 questions sur Mayotte, à ton niveau.</p>
      <div className="mt-4">
        <ModeCard to="/practice/training/mayotte" icon="🎲" title="Tout mélanger" text="Un peu de chaque thème." tone="bg-corail text-white" />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 md:gap-4">
        {CULTURE.map((key) => (
          <ModeCard
            key={key}
            to={`/practice/training/${key}`}
            icon={SKILL_LABELS[key].icon}
            title={SKILL_LABELS[key].label}
            text={ABOUT[key].text}
            tone={ABOUT[key].tone}
          />
        ))}
      </div>
      {CASSE_TETES && (
        <>
          <h2 className="mt-6 text-xl">Casse-tête du jour</h2>
          <div className="mt-2">
            <ModeCard to="/casse-tete" icon="🏘️" title="Le village mystère" text="Qui vit où, qui fait quoi ? Trois énigmes par jour, sans chrono." tone="bg-paper" />
          </div>
        </>
      )}
    </Screen>
  );
}
