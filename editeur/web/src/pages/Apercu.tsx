import { ChoicePad } from '@jeu/views/components/ChoicePad';
import { Correction } from '@jeu/views/components/Correction';
import { QuestionView } from '@jeu/views/components/QuestionView';
import { useState } from 'react';
import type { Champs } from '../api';

/** La question telle que dans le jeu, avec ses vrais composants : on peut y répondre. */
export function Apercu({ v, titreSource }: { v: Champs; titreSource?: string }) {
  const [reponse, setReponse] = useState<number | null>(null);
  const [place, setPlace] = useState(1);   // où tombe la bonne réponse
  const [bon = '', ...faux] = v.choix.map((c) => c || '…');
  const choix = faux.slice(0, 3);          // le jeu tire 3 mauvais choix, même s'il y en a plus
  const ou = Math.min(place, choix.length);
  choix.splice(ou, 0, bon);
  const rejouer = () => { setReponse(null); setPlace(Math.floor(Math.random() * 4)); };
  return (
    <div className="flex flex-col gap-3">
      <section className="page-card flex flex-col gap-4 p-5">
        <QuestionView size={reponse === null ? 'compact' : 'muted'} question={{ prompt: v.question || 'Ta question apparaîtra ici', visual: null }} />
        {reponse !== null && (
          <Correction key={reponse} correct={reponse === ou} expected={bon}
            explanation={[v.explication || '…', `Source : ${titreSource ?? '…'}.`]} />
        )}
      </section>
      <ChoicePad choices={choix} onPick={setReponse} disabled={reponse !== null} picked={reponse} correct={reponse === null ? null : ou} />
      {reponse === null
        ? <p className="aide text-center">Clique sur une réponse pour voir la correction.</p>
        : <button type="button" className="btn btn-marker" onClick={rejouer}>Rejouer</button>}
    </div>
  );
}
