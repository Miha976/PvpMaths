import { useState } from 'react';
import { BATEAUX } from '../../features';
import { formatProfileCode, profileLink } from '../../services/profileStore';
import { useApp } from '../../viewmodels/AppViewModel';
import { QrCode } from './QrCode';

/**
 * Code de profil : permet de retrouver son profil sur un autre appareil (mode en ligne).
 * Trois façons : scanner le QR code, ouvrir le lien partagé, ou recopier le code.
 */
export function ProfileCode() {
  const { profileId, profileToken, publicMode } = useApp();
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!publicMode || !profileToken || profileId === null) return null;
  const link = profileLink(profileId, profileToken);
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Mon profil AnliQuiz', text: 'Ouvre ce lien sur ton autre appareil :', url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      /* partage annulé */
    }
  };
  return (
    <div className="sheet p-5">
      <h2 className="mb-2 text-xl">Jouer sur un autre appareil</h2>
      <p className="mb-3 text-ink-soft">
        Scanne ce QR code avec l’autre appareil, ou recopie le code : tu retrouveras ton profil{BATEAUX ? ', tes étoiles et ton bateau' : ' et tes étoiles'}.
        Garde-le secret : il suffit pour ouvrir ton profil sur un autre appareil.
      </p>
      {shown ? (
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <QrCode text={link} label="QR code du profil, à scanner avec l’autre appareil" />
          <div className="flex flex-col gap-3">
            <p className="font-display text-2xl font-bold tracking-wider">
              <span className="marker">{formatProfileCode(profileId, profileToken)}</span>
            </p>
            <button type="button" className="btn btn-paper self-start" onClick={() => void share()}>
              {copied ? '✅ Lien copié' : '🔗 Envoyer le lien'}
            </button>
            <button type="button" className="btn btn-paper self-start" onClick={() => setShown(false)}>Cacher</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-paper" onClick={() => setShown(true)}>Afficher mon code</button>
      )}
    </div>
  );
}
