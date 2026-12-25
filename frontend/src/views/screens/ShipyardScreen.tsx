import { AVENTURE } from '../../features';
import type { BoatPaint, ShopItem } from '../../models/types';
import { useShipyardVM } from '../../viewmodels/useShipyardVM';
import { BoatPreview } from '../components/BoatPreview';
import { ErrorNote, Screen } from '../components/Screen';
import { TopBar } from '../components/TopBar';
import { useMediaQuery } from '../../viewmodels/useMediaQuery';

/**
 * Le chantier naval : changer de bateau (de la barque au bateau pirate, chacun ouvert par les îles terminées)
 * et le décorer (coque, voile, pavillon) avec les pièces d'or gagnées.
 */
export function ShipyardScreen() {
  const vm = useShipyardVM();
  const big = useMediaQuery('(min-width: 768px)');
  const gold = <span className="gold-pill" aria-label={`${vm.boat?.gold ?? 0} pièces d'or`}>🪙 {vm.boat?.gold ?? '…'}</span>;

  return (
    <Screen wide>
      <TopBar title={AVENTURE ? 'Chantier naval' : 'Mon bateau'} back={AVENTURE ? '/monde' : '/moi'} fromHistory right={gold} />
      {vm.error && <ErrorNote message={vm.error} />}
      {!vm.shop || !vm.paint ? (
        <p className="text-ink-soft">Chargement…</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-[1fr_1.2fr] md:items-start">
          {/* sur téléphone, l'aperçu reste en haut de l'écran : on voit l'essai même en bas de la liste */}
          <section className="sheet sticky top-1 z-10 flex flex-col items-center gap-2 p-3 md:static md:gap-3 md:p-4">
            <div className="shipyard-water flex w-full justify-center">
              <BoatPreview paint={vm.paint} size={big ? 280 : 150} label={vm.trying ? `Ton bateau avec : ${vm.trying.label}` : 'Ton bateau'} />
            </div>
            {vm.trying ? (
              <div className="grid w-full grid-cols-2 gap-2 text-center md:grid-cols-1">
                <p className="col-span-2 font-bold md:col-span-1">{vm.trying.label} : {vm.trying.price} 🪙</p>
                {vm.trying.description && <p className="col-span-2 text-sm text-ink-soft md:col-span-1">{vm.trying.description}</p>}
                {vm.islandsMissing(vm.trying) > 0 ? (
                  <p className="col-span-2 text-sm text-ink-soft md:col-span-1 md:text-base">
                    🔒 Le chantier ne le vend qu’aux marins qui ont terminé {vm.trying.iles}{'\u00a0'}îles.
                    Encore {vm.islandsMissing(vm.trying)} île{vm.islandsMissing(vm.trying) > 1 ? 's' : ''} à terminer !
                  </p>
                ) : vm.canAfford(vm.trying) ? (
                  <button type="button" className="btn btn-primary w-full" disabled={vm.busy} onClick={() => void vm.buy()}>
                    Acheter et poser
                  </button>
                ) : (
                  <p className="text-sm text-ink-soft md:text-base">
                    Il te manque {vm.trying.price - (vm.boat?.gold ?? 0)} 🪙. {AVENTURE ? 'Renfloue des épaves, relève le défi du jour ou gagne des étoiles !' : 'Relève le défi du jour pour en gagner !'}
                  </p>
                )}
                <button type="button" className="btn btn-paper w-full" onClick={vm.cancel}>Garder mon bateau</button>
              </div>
            ) : (
              <p className="text-center text-ink-soft">
                {vm.part === 'bateau' ? 'Touche un bateau pour l’essayer.' : 'Touche une décoration pour l’essayer.'}
              </p>
            )}
          </section>

          <section className="flex flex-col gap-4">
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${vm.parts.length}, minmax(0, 1fr))` }} role="tablist" aria-label="Partie du bateau">
              {vm.parts.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={vm.part === p}
                  className={`btn min-w-0 px-2 ${vm.part === p ? 'btn-primary' : 'btn-paper'}`}
                  onClick={() => vm.choosePart(p)}
                >
                  {vm.shop!.categories[p]}
                </button>
              ))}
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {vm.items.map((item) => (
                <li key={item.id}>
                  <ItemCard
                    item={item}
                    owned={vm.owns(item)}
                    worn={vm.isWorn(item)}
                    tried={vm.trying?.id === item.id}
                    lockedFor={vm.islandsMissing(item)}
                    paint={vm.boat!.paint}
                    disabled={vm.busy}
                    onPick={() => vm.pick(item)}
                  />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Screen>
  );
}

function ItemCard({ item, owned, worn, tried, disabled, lockedFor, paint, onPick }: {
  item: ShopItem; owned: boolean; worn: boolean; tried: boolean; disabled: boolean; lockedFor: number; paint: BoatPaint;
  onPick: () => void;
}) {
  const status = worn ? 'Sur ton bateau' : owned ? 'À toi' : lockedFor ? `🔒 ${item.iles} îles` : `${item.price} 🪙`;
  return (
    <button
      type="button"
      className={`shop-item ${worn ? 'is-worn' : ''} ${tried ? 'is-tried' : ''}`}
      aria-pressed={worn || tried}
      disabled={disabled}
      onClick={onPick}
    >
      {item.category === 'bateau'
        ? <BoatPreview paint={{ ...paint, bateau: item.paint as BoatPaint['bateau'] }} size={110} label={item.label} />
        : <Swatch item={item} />}
      <span className="font-bold leading-tight">{item.label}</span>
      <span className={`text-sm ${worn ? 'font-bold text-ok' : 'text-ink-soft'}`}>{status}</span>
    </button>
  );
}

/** Échantillon de la décoration : la couleur de la coque, les bandes de la voile, le pavillon. */
function Swatch({ item }: { item: ShopItem }) {
  const p = item.paint as Record<string, unknown>;
  if (item.category === 'coque') {
    return <span className="shop-swatch" style={{ background: `linear-gradient(180deg, ${p.deck} 0 35%, ${p.wood} 35% 100%)` }} />;
  }
  if (item.category === 'voile') {
    const colors = p.colors as string[];
    const stops = colors.length === 1 ? colors[0]
      : colors.length === 2 ? `repeating-linear-gradient(90deg, ${colors[0]} 0 8px, ${colors[1]} 8px 16px)`
        : `linear-gradient(90deg, ${colors.map((c, i) => `${c} ${(100 * i) / colors.length}% ${(100 * (i + 1)) / colors.length}%`).join(', ')})`;
    return <span className="shop-swatch" style={{ background: stops }}>{p.stars ? <span className="text-[#ffe27a]">✦ ✦</span> : null}</span>;
  }
  return (
    <span className="shop-swatch" style={{ background: p.color as string, color: (p.ink as string) ?? undefined }}>
      {(p.symbol as string) ?? ''}
    </span>
  );
}
