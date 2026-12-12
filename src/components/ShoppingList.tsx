import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, RotateCcw, ShoppingBag, Trash2, X } from 'lucide-react';
import type { GiftIdea, GiftShape } from '../types';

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
      <li key={item.id} className="py-2.5 flex items-center justify-between gap-3">
        <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={item.checked}
            onChange={() => toggleChecked(item.id)}
            className="h-4 w-4 rounded border-[#CFC6B8] accent-[#16302B] cursor-pointer shrink-0"
          />
          <span
            className={`text-sm leading-snug truncate ${
              item.checked ? 'line-through text-[#86928D]' : 'text-[#16302B] font-medium'
            }`}
          >
            {item.label}
          </span>
        </label>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`font-mono text-sm tabular-nums ${
              item.checked ? 'text-[#86928D]' : 'text-[#16302B] font-medium'
            }`}
          >
            {formatEuro(item.priceEur)}
          </span>

          {!item.isGift && (
            <button
              type="button"
              onClick={() => removeSupply(item.id)}
              aria-label={`Remove ${item.label}`}
              title="Already have this? Remove"
              className="p-1 rounded text-[#86928D] hover:text-[#B91C1C] hover:bg-[#FDF2F2] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </li>
    );
  }

  return (
    <section
      aria-label="Shopping list"
      className="bg-white border border-[#E6DFD5] rounded-2xl p-4 sm:p-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#EFEAE2]">
        <div className="flex items-center gap-2 min-w-0">
          <ShoppingBag className="w-4 h-4 text-[#A61C24] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#16302B] leading-tight">
              Shopping List
            </h3>
            <p className="text-xs text-[#5B6B65] truncate">
              Gifts &amp; {SHAPE_LABEL[gift.wrappingShape].toLowerCase()} wrapping checklist
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void copyList()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D9D1C5] bg-white hover:bg-[#F3EFE9] text-xs font-medium text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>

          {hasRemovedSupplies && (
            <button
              type="button"
              onClick={resetList}
              aria-label="Restore removed supplies"
              className="p-1.5 rounded-lg border border-[#D9D1C5] bg-white hover:bg-[#F3EFE9] text-[#5B6B65] hover:text-[#16302B] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping list"
            className="p-1.5 rounded-lg text-[#5B6B65] hover:text-[#16302B] hover:bg-[#FAF8F5] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Section 1: Gifts */}
      <div className="pt-3.5">
        <div className="flex items-center justify-between gap-2 pb-1">
          <h4 className="text-xs font-semibold text-[#5B6B65]">Gifts</h4>
          <span className="font-mono text-xs font-medium tabular-nums text-[#5B6B65]">
            {formatEuro(giftsSubtotal)}
          </span>
        </div>
        <ul className="divide-y divide-[#F2EDE5]">
          {giftItems.map(renderItemRow)}
        </ul>
      </div>

      {/* Section 2: Shape Wrapping */}
      <div className="pt-3 mt-2 border-t border-[#EFEAE2]">
        <div className="flex items-center justify-between gap-2 pb-1">
          <h4 className="text-xs font-semibold text-[#5B6B65]">{wrappingSectionTitle}</h4>
          <span className="font-mono text-xs font-medium tabular-nums text-[#5B6B65]">
            {formatEuro(wrappingSubtotal)}
          </span>
        </div>
        {wrappingItems.length > 0 ? (
          <ul className="divide-y divide-[#F2EDE5]">
            {wrappingItems.map(renderItemRow)}
          </ul>
        ) : (
          <p className="py-2 text-xs text-[#86928D]">
            All wrapping supplies removed—using what you already have at home.
          </p>
        )}
      </div>

      {/* Total & Budget status */}
      <div
        className={`mt-3 rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
          isOverBudget
            ? 'bg-[#FDF2F2] border-[#E7B5B8] text-[#B91C1C]'
            : 'bg-[#FAF8F5] border-[#E6DFD5] text-[#16302B]'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-medium">
          {isOverBudget && <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />}
          <span>
            {isOverBudget
              ? `Over ${formatEuro(budget)} budget by ${formatEuro(diff)}`
              : `Within ${formatEuro(budget)} budget · ${formatEuro(Math.abs(diff))} left`}
          </span>
        </div>

        <div className="flex items-baseline gap-2 shrink-0">
          <span className="text-xs opacity-80">Total</span>
          <span
            className={`font-mono text-lg font-bold tabular-nums ${
              isOverBudget ? 'text-[#B91C1C]' : 'text-[#16302B]'
            }`}
          >
            {formatEuro(totalEur)}
          </span>
        </div>
      </div>
    </section>
  );
}
