import type { ShopItem } from '../../models/types';
import { PARTS, useShipyardVM } from '../../viewmodels/useShipyardVM';
import { BoatPreview } from '../components/BoatPreview';
import { ErrorNote, Screen } from '../components/Screen';
import { TopBar } from '../components/TopBar';

/** Le chantier naval : décorer son bateau (coque, voile, pavillon) avec les pièces d'or gagnées. */
export function ShipyardScreen() {
  const vm = useShipyardVM();
  const gold = <span className="gold-pill" aria-label={`${vm.boat?.gold ?? 0} pièces d'or`}>🪙 {vm.boat?.gold ?? '…'}</span>;

  return (
    <Screen wide>
      <TopBar title="Chantier naval" back="/monde" fromHistory right={gold} />
      {vm.error && <ErrorNote message={vm.error} />}
      {!vm.shop || !vm.paint ? (
        <p className="text-ink-soft">Chargement…</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-[1fr_1.2fr] md:items-start">
          <section className="sheet flex flex-col items-center gap-3 p-4">
            <div className="shipyard-water flex w-full justify-center">
              <BoatPreview paint={vm.paint} size={280} label={vm.trying ? `Ton bateau avec : ${vm.trying.label}` : 'Ton bateau'} />
            </div>
            {vm.trying ? (
              <div className="flex w-full flex-col gap-2 text-center">
                <p className="font-bold">{vm.trying.label} : {vm.trying.price} 🪙</p>
                {vm.canAfford(vm.trying) ? (
                  <button type="button" className="btn btn-primary w-full" disabled={vm.busy} onClick={() => void vm.buy()}>
                    Acheter et poser
                  </button>
                ) : (
                  <p className="text-ink-soft">
                    Il te manque {vm.trying.price - (vm.boat?.gold ?? 0)} 🪙. Renfloue des épaves, relève le défi du jour ou gagne des étoiles !
                  </p>
                )}
                <button type="button" className="btn btn-paper w-full" onClick={vm.cancel}>Garder mon bateau</button>
              </div>
            ) : (
              <p className="text-center text-ink-soft">Touche une décoration pour l'essayer.</p>
            )}
          </section>

          <section className="flex flex-col gap-4">
            <div className="flex gap-2" role="tablist" aria-label="Partie du bateau">
              {PARTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={vm.part === p}
                  className={`btn flex-1 ${vm.part === p ? 'btn-primary' : 'btn-paper'}`}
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

function ItemCard({ item, owned, worn, tried, disabled, onPick }: {
  item: ShopItem; owned: boolean; worn: boolean; tried: boolean; disabled: boolean; onPick: () => void;
}) {
  const status = worn ? 'Sur ton bateau' : owned ? 'À toi' : `${item.price} 🪙`;
  return (
    <button
      type="button"
      className={`shop-item ${worn ? 'is-worn' : ''} ${tried ? 'is-tried' : ''}`}
      aria-pressed={worn || tried}
      disabled={disabled}
      onClick={onPick}
    >
      <Swatch item={item} />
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
