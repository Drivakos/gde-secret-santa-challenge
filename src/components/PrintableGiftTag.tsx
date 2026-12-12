import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Printer, X } from 'lucide-react';
import { btn, fieldClass } from '../ui';
import { WaxSeal } from './illustrations';

interface PrintableGiftTagProps {
  recipientName: string;
  message: string;
  onClose: () => void;
}

export function PrintableGiftTag({ recipientName, message, onClose }: PrintableGiftTagProps) {
  const prefersReducedMotion = useReducedMotion();
  const [nameInput, setNameInput] = useState(recipientName.trim() || 'Someone Special');
  const printTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setNameInput(recipientName.trim() || 'Someone Special');
  }, [recipientName]);

  useEffect(() => {
    const delayMs = prefersReducedMotion ? 120 : 620;
    printTimerRef.current = window.setTimeout(() => {
      printTimerRef.current = null;
      window.print();
    }, delayMs);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (printTimerRef.current !== null) {
        window.clearTimeout(printTimerRef.current);
        printTimerRef.current = null;
      }
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, prefersReducedMotion]);

  function handleManualPrint() {
    if (printTimerRef.current !== null) {
      window.clearTimeout(printTimerRef.current);
      printTimerRef.current = null;
    }
    window.print();
  }

  const tagTransition = (delay: number) =>
    prefersReducedMotion ? { duration: 0 } : { delay, duration: 0.26, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Printable gift tag"
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0.05 : 0.22, ease: 'easeOut' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-night/80 p-4 backdrop-blur-[3px] print:static print:block print:bg-transparent print:p-0 print:backdrop-blur-none print:!opacity-100"
    >
      {/* Preview controls, not printed */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: -10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
        transition={{ duration: prefersReducedMotion ? 0.05 : 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="mb-6 flex w-full max-w-md flex-wrap items-end gap-2.5 rounded-2xl border-2 border-pine-line bg-pine p-3.5 print:hidden"
      >
        <div className="min-w-0 flex-[1_1_180px]">
          <label
            htmlFor="print-tag-to"
            className="mb-1 block font-mono text-[13px] font-bold uppercase tracking-[0.08em] text-mint"
          >
            To:
          </label>
          <input
            id="print-tag-to"
            type="text"
            maxLength={60}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            className={fieldClass}
          />
        </div>
        <button type="button" onClick={handleManualPrint} className={`${btn('candy')} min-h-12`}>
          <Printer className="w-4 h-4" aria-hidden="true" />
          <span>Print</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close print preview"
          className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-pine-edge text-paper transition-colors hover:bg-night cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </motion.div>

      {/* The kraft tag, swinging in from its string */}
      <motion.div
        id="printable-gift-tag"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18, scale: 0.9, rotate: -4.5 }}
        animate={
          prefersReducedMotion
            ? { opacity: 1, y: 0, scale: 1, rotate: 0 }
            : { opacity: 1, y: 0, scale: 1, rotate: [-4.5, 2, -0.8, 0] }
        }
        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.94, rotate: 2 }}
        transition={
          prefersReducedMotion
            ? { duration: 0.05 }
            : {
                duration: 0.52,
                ease: [0.16, 1, 0.3, 1],
                rotate: { duration: 0.56, times: [0, 0.45, 0.78, 1], ease: 'easeOut' },
              }
        }
        className="relative w-[340px] max-w-full origin-[50%_0px] print:mx-auto print:mt-16 print:!transform-none print:!opacity-100"
      >
        {/* String loop above the eyelet */}
        <svg
          aria-hidden="true"
          width="80"
          height="56"
          viewBox="0 0 80 56"
          className="absolute -top-12 left-1/2 -translate-x-1/2"
        >
          <path d="M40 54C30 34 22 14 34 6s20 2 12 18c-4 8-6 18-6 30" fill="none" stroke="var(--color-candy)" strokeWidth="4" strokeLinecap="round" />
        </svg>

        <div
          className="relative bg-kraft px-8 pb-9 pt-20 text-center text-kraft-ink shadow-[0_24px_50px_rgb(0_0_0/0.45)] print:shadow-none"
          style={{ clipPath: 'polygon(28% 0, 72% 0, 100% 15%, 100% 100%, 0 100%, 0 15%)' }}
        >
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-5 h-7 w-7 -translate-x-1/2 rounded-full bg-paper shadow-[0_0_0_5px_var(--color-brass)] print:bg-white"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 top-14 rounded-lg border-2 border-dashed border-kraft-line"
          />

          <div className="relative z-10 space-y-5">
            <motion.div initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={tagTransition(0.14)} className="print:!transform-none print:!opacity-100">
              <div className="font-mono text-[12px] font-bold uppercase tracking-[0.2em] text-candy-dark">
                Season’s Greetings
              </div>
              <div className="mt-2 font-display text-[32px] leading-tight text-candy-dark">
                To: {nameInput.trim() || 'Someone Special'}
              </div>
            </motion.div>

            <motion.p initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={tagTransition(0.22)} className="px-1 font-mono text-[18px] italic leading-relaxed print:!transform-none print:!opacity-100">
              “{message}”
            </motion.p>

            <motion.div initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={tagTransition(0.3)} className="flex items-center justify-center gap-3 border-t-2 border-dashed border-kraft-line pt-4 print:!transform-none print:!opacity-100">
              <div className="text-left">
                <div className="font-mono text-sm font-bold text-ink-muted">With holiday cheer,</div>
                <div className="font-display text-2xl leading-tight text-holly">Your Secret Santa</div>
              </div>
              <WaxSeal size={48} letter="S" />
            </motion.div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
