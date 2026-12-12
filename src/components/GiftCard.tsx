import type { ReactNode } from 'react';
import { Package, RefreshCw, ShoppingBag, Store, Trash2 } from 'lucide-react';
import type { GiftIdea } from '../types';
import { btn } from '../ui';
import { GiftThumbnail } from './GiftThumbnail';
import { GiftTagNote } from './GiftTagNote';
import { SHAPE_TINT } from './illustrations';

export type GiftCardStatus = 'draft' | 'saved' | 'bought';

interface GiftCardProps {
  gift: GiftIdea;
  status: GiftCardStatus;
  /** "Match No. n" eyebrow on Matchmaker results. */
  matchNumber?: number;
  size?: 'lg' | 'md';
  photoUrl?: string | null;
  photoLoading?: boolean;
  /** Multi-select checkbox (Matchmaker results). */
  select?: { checked: boolean; onToggle: () => void };
  /** Reroll this one gift (Matchmaker results). */
  reroll?: { busy: boolean; disabled: boolean; onClick: () => void };
  tag: { expanded: boolean; onToggle: () => void; copied: boolean; onCopy: () => void; onPrint: () => void };
  /** Status action: save, saved + remove, or the bought toggle. */
  primaryAction: ReactNode;
  market: { open: boolean; onToggle: () => void };
  shopping: { active?: boolean; onClick: () => void };
  wrap: { active?: boolean; onClick: () => void };
  /** Icon-only remove button in the corner (Gift Vault). */
  remove?: { busy: boolean; onClick: () => void };
  dimmed?: boolean;
  /** Marketplace results panel, shown under the card body. */
  children?: ReactNode;
}

const STATUS_STAMP: Record<GiftCardStatus, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'text-candy bg-candy-soft border-candy border-dashed' },
  saved: { label: 'In the Vault', className: 'text-holly bg-holly-soft border-holly' },
  bought: { label: 'Bought', className: 'text-gold-ink bg-gold-soft border-gold-ink' },
};

function formatEuro(amount: number): string {
  const hasCents = Math.abs(amount - Math.round(amount)) > 0.005;
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** One gift, used by Matchmaker results and the Gift Vault. */
export function GiftCard({
  gift,
  status,
  matchNumber,
  size = 'lg',
  photoUrl,
  photoLoading,
  select,
  reroll,
  tag,
  primaryAction,
  market,
  shopping,
  wrap,
  remove,
  dimmed = false,
  children,
}: GiftCardProps) {
  const stamp = STATUS_STAMP[status];
  const selected = Boolean(select?.checked);
  const bought = status === 'bought';

  return (
    <article
      className={`overflow-hidden rounded-[22px] text-ink transition-shadow ${
        bought ? 'bg-paper-faded' : 'bg-paper'
      } ${
        selected
          ? 'shadow-[0_0_0_4px_var(--color-gold),0_18px_40px_rgb(0_0_0/0.45)]'
          : 'shadow-[0_18px_40px_rgb(0_0_0/0.35)]'
      } ${dimmed ? 'opacity-70' : ''}`}
    >
      <div className="flex flex-col sm:flex-row">
        <div
          className={`relative flex shrink-0 flex-col items-center justify-center gap-2.5 px-3 py-5 sm:w-[170px] ${SHAPE_TINT[gift.wrappingShape]}`}
        >
          {select && (
            <label className="absolute left-3 top-3 flex min-h-9 items-center gap-2 font-mono text-[13px] font-bold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={select.checked}
                onChange={select.onToggle}
                aria-label={`Select ${gift.title}`}
                className="h-5 w-5 accent-gold cursor-pointer"
              />
              <span>Pick</span>
            </label>
          )}
          <GiftThumbnail
            title={gift.title}
            shape={gift.wrappingShape}
            cachedPhotoUrl={photoUrl}
            isLoading={photoLoading}
            size={size === 'lg' ? 'md' : 'sm'}
          />
          <span className="rounded-full bg-black/30 px-2.5 py-1 font-mono text-[13px] font-bold uppercase tracking-[0.1em] text-white">
            Wrap: {gift.wrappingShape}
          </span>
        </div>

        <div className={`relative flex min-w-0 flex-1 flex-col gap-3.5 ${size === 'lg' ? 'p-6' : 'p-5'}`}>
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0 flex-[1_1_240px]">
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                {matchNumber !== undefined && (
                  <span className="font-mono text-[13px] font-bold uppercase tracking-[0.12em] text-candy">
                    Match No. {matchNumber}
                  </span>
                )}
                <span
                  className={`rounded-full border-[1.5px] px-2.5 py-0.5 font-mono text-[12px] font-bold uppercase tracking-[0.1em] ${stamp.className}`}
                >
                  {stamp.label}
                </span>
              </div>
              <h3
                className={`font-sans font-bold leading-snug ${size === 'lg' ? 'text-[22px]' : 'text-lg'} ${
                  bought ? 'text-ink-muted line-through' : 'text-holly'
                }`}
              >
                {gift.title}
              </h3>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-2">
              <span className="rounded-xl border-2 border-dashed border-candy bg-candy-soft px-3 py-1.5 font-display text-2xl leading-none text-candy">
                ~{formatEuro(gift.estimatedPriceEur)}
              </span>
              {reroll && (
                <button
                  type="button"
                  disabled={reroll.disabled}
                  onClick={reroll.onClick}
                  title="Shake up only this gift"
                  className={btn('outline', 'sm')}
                >
                  <RefreshCw className={`w-4 h-4 ${reroll.busy ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{reroll.busy ? 'Shaking...' : 'Shake it again'}</span>
                </button>
              )}
            </div>
          </div>

          <p className="text-base leading-relaxed text-ink-soft">{gift.whyItFits}</p>

          <GiftTagNote message={gift.giftTagMessage} {...tag} />

          <div className={`flex flex-wrap items-center gap-2 ${remove ? 'pr-12' : ''}`}>
            {primaryAction}
            <button
              type="button"
              aria-pressed={market.open}
              onClick={market.onToggle}
              className={btn(market.open ? 'holly' : 'candy', size === 'lg' ? 'md' : 'sm')}
            >
              <Store className="w-4 h-4" aria-hidden="true" />
              <span>Find it in the shops</span>
            </button>
            <button
              type="button"
              aria-pressed={Boolean(shopping.active)}
              onClick={shopping.onClick}
              className={btn(shopping.active ? 'holly' : 'outlineCandy', size === 'lg' ? 'md' : 'sm')}
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>Santa’s shopping list</span>
            </button>
            <button
              type="button"
              aria-pressed={Boolean(wrap.active)}
              onClick={wrap.onClick}
              className={btn(wrap.active ? 'holly' : 'outline', size === 'lg' ? 'md' : 'sm')}
            >
              <Package className="w-4 h-4" aria-hidden="true" />
              <span>{wrap.active ? 'Hide the guide' : 'Wrap it up'}</span>
            </button>
          </div>

          {remove && (
            <button
              type="button"
              disabled={remove.busy}
              onClick={remove.onClick}
              aria-label={`Remove ${gift.title}`}
              className="absolute bottom-5 right-5 flex h-10 w-10 items-center justify-center rounded-full border-2 border-paper-line bg-field text-candy-dark transition-colors hover:bg-candy-soft disabled:opacity-55 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {children && <div className="border-t-2 border-dashed border-paper-line px-5 py-4">{children}</div>}
    </article>
  );
}
