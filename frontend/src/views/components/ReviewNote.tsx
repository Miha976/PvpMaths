import type { ReviewInfo } from '../../models/types';

/** Après la révision d'une erreur du cahier : les étapes franchies, et quand elle reviendra. */
export function ReviewNote({ review }: { review: ReviewInfo }) {
  const { box, mastered, steps, inDays } = review;
  const message = mastered
    ? 'Erreur maîtrisée : elle quitte ton cahier !'
    : box === 0
      ? 'Pas encore : elle reste dans ton cahier, et tu la reverras bientôt.'
      : `Bien ! Elle reviendra ${inDays === 1 ? 'demain' : `dans ${inDays} jours`}, avec d’autres nombres, pour vérifier que c’est bien retenu.`;
  return (
    <div className={`pop-in flex items-center gap-3 rounded-xl px-4 py-2 ${mastered ? 'bg-ok-light' : 'bg-paper-line/40'}`} role="status">
      <span className="flex shrink-0 gap-1" aria-label={`${box} révision${box > 1 ? 's' : ''} réussie${box > 1 ? 's' : ''} sur ${steps}`}>
        {Array.from({ length: steps }, (_, i) => (
          <span key={i} className={`review-dot ${i < box ? 'is-done' : ''}`} aria-hidden />
        ))}
      </span>
      <span className="text-base font-bold">{message}</span>
    </div>
  );
}
