import { Check, ChevronDown, ChevronUp, Copy, Printer } from 'lucide-react';
import { btn } from '../ui';

interface GiftTagNoteProps {
  message: string;
  expanded: boolean;
  onToggle: () => void;
  copied: boolean;
  onCopy: () => void;
  onPrint: () => void;
}

/** Kraft gift tag with the tag message, Print and Copy. Collapsed by default. */
export function GiftTagNote({ message, expanded, onToggle, copied, onCopy, onPrint }: GiftTagNoteProps) {
  return (
    <div className="relative rounded-[6px_6px_6px_32px] bg-kraft py-3 pl-11 pr-3.5 text-kraft-ink">
      <span
        aria-hidden="true"
        className="absolute left-3.5 top-[22px] h-3.5 w-3.5 rounded-full bg-paper shadow-[inset_0_0_0_2px_var(--color-kraft-line)]"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={onToggle}
          className="inline-flex min-h-9 items-center gap-1.5 font-mono text-[13px] font-bold uppercase tracking-[0.1em] cursor-pointer hover:text-candy-dark"
        >
          {expanded ? (
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          )}
          <span>Gift-tag message</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={onPrint} className={btn('kraft', 'sm')}>
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Print the tag</span>
          </button>
          <button
            type="button"
            onClick={onCopy}
            className={btn('kraftOutline', 'sm')}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>Copy tag</span>
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <p className="mt-2 border-t-2 border-dashed border-kraft-line pt-2 font-mono text-[17px] italic leading-relaxed">
          “{message}”
        </p>
      )}
    </div>
  );
}
