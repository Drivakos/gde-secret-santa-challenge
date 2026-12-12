import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, RotateCcw, Trash2, X } from 'lucide-react';
import type { GiftIdea, GiftShape } from '../types';
import { btn, eyebrowClass } from '../ui';

// Zigzag bottom edge, like paper torn off a roll.
const TORN_EDGE = `polygon(0 0, 100% 0, 100% calc(100% - 12px), ${Array.from({ length: 25 }, (_, i) => {
  const x = 100 - (i + 1) * 4;
  return `${x + 2}% 100%, ${x}% calc(100% - 12px)`;
}).join(', ')})`;

interface ChecklistItem {
  id: string;
  label: string;
  note: string;
  priceEur: number;
  checked: boolean;
  isGift?: boolean;
}

const WRAP_SUPPLIES_BY_SHAPE: Record<GiftShape, Array<{ id: string; label: string; note: string; priceEur: number }>> = {
  box: [
    { id: 'paper', label: 'Festive wrapping paper roll (2m)', note: 'Wrapping', priceEur: 2.5 },
    { id: 'tape', label: 'Clear gift tape dispenser', note: 'Wrapping', priceEur: 1.5 },
    { id: 'ribbon', label: 'Satin ribbon & paper gift tag', note: 'Wrapping', priceEur: 2.0 },
  ],
  bottle: [
    { id: 'paper', label: 'Kraft or patterned bottle wrap sheet', note: 'Wrapping', priceEur: 2.0 },
    { id: 'tape', label: 'Double-sided craft tape', note: 'Wrapping', priceEur: 1.8 },
    { id: 'bow', label: 'Collar bow & paper gift tag', note: 'Wrapping', priceEur: 1.7 },
  ],
  soft: [
    { id: 'paper', label: 'Heavy wrapping sheet & tissue pack', note: 'Wrapping', priceEur: 2.5 },
    { id: 'tape', label: 'Clear gift tape', note: 'Wrapping', priceEur: 1.5 },
    { id: 'seal', label: 'Sticker seal & paper gift tag', note: 'Wrapping', priceEur: 1.5 },
  ],
  awkward: [
    { id: 'paper', label: 'Extra-wide wrapping sheet (3m)', note: 'Wrapping', priceEur: 3.0 },
    { id: 'tape', label: 'Strong hold gift tape', note: 'Wrapping', priceEur: 1.8 },
    { id: 'twine', label: 'Baker’s twine & paper gift tag', note: 'Wrapping', priceEur: 2.2 },
  ],
};

function buildInitialItems(gift: GiftIdea): ChecklistItem[] {
  return [
    {
      id: 'gift',
      label: gift.title,
      note: 'Gift',
      priceEur: gift.estimatedPriceEur,
      checked: false,
      isGift: true,
    },
    ...WRAP_SUPPLIES_BY_SHAPE[gift.wrappingShape].map((supply) => ({
      ...supply,
      checked: false,
    })),
  ];
}

function formatEuro(amount: number): string {
  const hasCents = Math.abs(amount - Math.round(amount)) > 0.005;
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

interface ShoppingListProps {
  gift: GiftIdea;
  budget: number;
  onClose: () => void;
}

const SHAPE_LABEL: Record<GiftShape, string> = {
  box: 'Box',
  bottle: 'Bottle',
  soft: 'Soft',
  awkward: 'Awkward',
};

export function ShoppingList({ gift, budget, onClose }: ShoppingListProps) {
  const [items, setItems] = useState<ChecklistItem[]>(() => buildInitialItems(gift));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setItems(buildInitialItems(gift));
    setCopied(false);
  }, [gift]);

  const giftItems = items.filter((item) => item.isGift);
  const wrappingItems = items.filter((item) => !item.isGift);

  const giftsSubtotal = Math.round(giftItems.reduce((sum, item) => sum + item.priceEur, 0) * 100) / 100;
  const wrappingSubtotal = Math.round(wrappingItems.reduce((sum, item) => sum + item.priceEur, 0) * 100) / 100;
  const totalEur = Math.round((giftsSubtotal + wrappingSubtotal) * 100) / 100;
  const diff = Math.round((totalEur - budget) * 100) / 100;
  const isOverBudget = totalEur > budget;
  const hasRemovedSupplies = wrappingItems.length < WRAP_SUPPLIES_BY_SHAPE[gift.wrappingShape].length;
  const wrappingSectionTitle = `${SHAPE_LABEL[gift.wrappingShape]} Wrapping`;

  function toggleChecked(id: string) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  }

  function removeSupply(id: string) {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  function resetList() {
    setItems(buildInitialItems(gift));
  }

  async function copyList() {
    const formatLine = (item: ChecklistItem) =>
      `- [${item.checked ? 'x' : ' '}] ${item.label} (${formatEuro(item.priceEur)})`;

    const lines = [
      `Gifts (${formatEuro(giftsSubtotal)}):`,
      ...giftItems.map(formatLine),
      '',
      `${wrappingSectionTitle} (${formatEuro(wrappingSubtotal)}):`,
      ...wrappingItems.map(formatLine),
      '',
      `Total: ${formatEuro(totalEur)} (Budget: ${formatEuro(budget)})`,
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure silently
    }
  }

  function renderItemRow(item: ChecklistItem) {
    return (
      <li key={item.id} className="flex items-center justify-between gap-3 border-b-[1.5px] border-dotted border-paper-dot py-2">
        <label className="flex min-h-10 min-w-0 flex-1 items-center gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={item.checked}
            onChange={() => toggleChecked(item.id)}
            className="h-5 w-5 shrink-0 accent-holly cursor-pointer"
          />
          <span
            className={`truncate text-base leading-snug ${
              item.checked ? 'text-ink-muted line-through' : 'font-medium text-ink'
            }`}
          >
            {item.label}
          </span>
        </label>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`font-mono text-base font-bold tabular-nums ${item.checked ? 'text-ink-muted' : 'text-ink'}`}>
            {formatEuro(item.priceEur)}
          </span>
          {!item.isGift && (
            <button
              type="button"
              onClick={() => removeSupply(item.id)}
              aria-label={`Remove ${item.label}`}
              title="Already have this? Remove"
              className="flex h-9 w-9 items-center justify-center rounded-full text-candy-dark transition-colors hover:bg-candy-soft cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </li>
    );
  }

  return (
    <section
      aria-label="Shopping list"
      className="bg-paper px-5 pb-10 pt-6 text-ink shadow-[0_30px_60px_rgb(0_0_0/0.5)] sm:px-7"
      style={{ clipPath: TORN_EDGE, borderRadius: '6px 6px 0 0' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[28px] leading-tight text-holly">Santa’s shopping list</h3>
          <p className="mt-1 text-[15px] text-ink-muted">
            Gifts &amp; {SHAPE_LABEL[gift.wrappingShape].toLowerCase()} wrapping checklist
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => void copyList()} className={btn('holly', 'sm')}>
            {copied ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
          {hasRemovedSupplies && (
            <button
              type="button"
              onClick={resetList}
              aria-label="Restore removed supplies"
              className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-paper-line text-ink-soft transition-colors hover:bg-paper-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping list"
            className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-paper-line text-ink-soft transition-colors hover:bg-paper-2 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h4 className={`${eyebrowClass} text-[13px] text-candy`}>Gifts</h4>
          <span className="font-mono text-sm font-bold tabular-nums text-ink-muted">{formatEuro(giftsSubtotal)}</span>
        </div>
        <ul>{giftItems.map(renderItemRow)}</ul>
      </div>

      <div className="mt-5">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h4 className={`${eyebrowClass} text-[13px] text-candy`}>{wrappingSectionTitle}</h4>
          <span className="font-mono text-sm font-bold tabular-nums text-ink-muted">{formatEuro(wrappingSubtotal)}</span>
        </div>
        {wrappingItems.length > 0 ? (
          <ul>{wrappingItems.map(renderItemRow)}</ul>
        ) : (
          <p className="py-2 text-[15px] text-ink-muted">
            All wrapping supplies removed. Using what you already have at home.
          </p>
        )}
      </div>

      <div
        className={`mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 ${
          isOverBudget ? 'bg-candy text-white' : 'bg-holly text-paper'
        }`}
      >
        <div className="flex items-center gap-2 text-[15px] font-semibold">
          {isOverBudget && <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />}
          <span>
            {isOverBudget
              ? `Over ${formatEuro(budget)} budget by ${formatEuro(diff)}`
              : `Within ${formatEuro(budget)} budget · ${formatEuro(Math.abs(diff))} left`}
          </span>
        </div>
        <div className="flex shrink-0 items-baseline gap-2">
          <span className="font-mono text-sm font-bold uppercase tracking-[0.1em]">Total</span>
          <span className="font-display text-[28px] leading-none tabular-nums">{formatEuro(totalEur)}</span>
        </div>
      </div>
    </section>
  );
}
