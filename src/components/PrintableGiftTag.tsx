import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Printer, X } from 'lucide-react';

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

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Printable gift tag"
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0.05 : 0.22, ease: 'easeOut' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#16302B]/55 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 overflow-y-auto print:static print:bg-transparent print:backdrop-blur-none print:p-0 print:block print:!opacity-100"
    >
      {/* Non-printing preview controls */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: -10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
        transition={{ duration: prefersReducedMotion ? 0.05 : 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-sm mb-4 bg-white border border-[#E6DFD5] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm print:hidden"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <label htmlFor="print-tag-to" className="text-xs font-medium text-[#5B6B65] shrink-0">
            To:
          </label>
          <input
            id="print-tag-to"
            type="text"
            maxLength={60}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            className="w-full min-w-0 rounded-lg border border-[#D9D1C5] bg-[#FAF8F5] px-2.5 py-1 text-xs font-medium text-[#16302B] focus:bg-white focus:border-[#16302B] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleManualPrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#A61C24] hover:bg-[#8E161D] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close print preview"
            className="p-1.5 rounded-lg text-[#5B6B65] hover:text-[#16302B] hover:bg-[#FAF8F5] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </motion.div>

      {/* Festive Printable Gift Tag — hangs & swings from the ribbon eyelet */}
      <motion.div
        id="printable-gift-tag"
        initial={
          prefersReducedMotion
            ? false
            : { opacity: 0, y: 18, scale: 0.9, rotate: -4.5 }
        }
        animate={
          prefersReducedMotion
            ? { opacity: 1, y: 0, scale: 1, rotate: 0 }
            : {
                opacity: 1,
                y: 0,
                scale: 1,
                rotate: [-4.5, 2, -0.8, 0],
              }
        }
        exit={
          prefersReducedMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 14, scale: 0.94, rotate: 2 }
        }
        transition={
          prefersReducedMotion
            ? { duration: 0.05 }
            : {
                duration: 0.52,
                ease: [0.16, 1, 0.3, 1],
                rotate: { duration: 0.56, times: [0, 0.45, 0.78, 1], ease: 'easeOut' },
              }
        }
        className="relative w-[340px] max-w-full origin-[50%_24px] bg-[#FFFDF9] text-[#16302B] rounded-2xl shadow-xl print:shadow-none print:mx-auto print:mt-16 print:!transform-none print:!opacity-100 px-8 pt-14 pb-9 border border-[#DED5C7]"
      >
        {/* Ribbon hole & decorative loop at top */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.75, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { delay: 0.1, duration: 0.28, ease: [0.16, 1, 0.3, 1] }
          }
          className="absolute top-3.5 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none print:!transform-none print:!opacity-100"
        >
          <svg
            width="44"
            height="32"
            viewBox="0 0 44 32"
            fill="none"
            aria-hidden="true"
            className="-mb-3 text-[#A61C24]"
          >
            <path
              d="M22 20 C14 8, 6 10, 12 18 C16 22, 22 20, 22 20 Z"
              stroke="currentColor"
              strokeWidth="1.6"
              fill="#FDF2F2"
            />
            <path
              d="M22 20 C30 8, 38 10, 32 18 C28 22, 22 20, 22 20 Z"
              stroke="currentColor"
              strokeWidth="1.6"
              fill="#FDF2F2"
            />
          </svg>
          <div className="w-6 h-6 rounded-full border-2 border-[#B88933] bg-[#FAF8F5] print:bg-white flex items-center justify-center shadow-inner">
            <div className="w-3 h-3 rounded-full border border-[#D4CBB8] bg-white" />
          </div>
        </motion.div>

        {/* Festive SVG holiday border */}
        <svg
          aria-hidden="true"
          viewBox="0 0 340 420"
          preserveAspectRatio="none"
          className="absolute inset-2.5 w-[calc(100%-20px)] h-[calc(100%-20px)] pointer-events-none"
          fill="none"
        >
          {/* Outer pine border */}
          <motion.rect
            x="2"
            y="2"
            width="336"
            height="416"
            rx="12"
            stroke="#16302B"
            strokeWidth="1.5"
            initial={prefersReducedMotion ? false : { pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { delay: 0.08, duration: 0.45, ease: [0.16, 1, 0.3, 1] }
            }
          />
          {/* Inner dashed crimson holiday border */}
          <motion.rect
            x="8"
            y="8"
            width="324"
            height="404"
            rx="8"
            stroke="#A61C24"
            strokeWidth="1"
            strokeDasharray="5 4"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { delay: 0.2, duration: 0.28, ease: 'easeOut' }
            }
          />

          {/* Holly corners */}
          <motion.g
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { delay: 0.22, duration: 0.26, ease: [0.16, 1, 0.3, 1] }
            }
          >
            {/* Top-left holly corner */}
            <circle cx="18" cy="18" r="2.5" fill="#A61C24" />
            <circle cx="24" cy="15" r="2" fill="#A61C24" />
            <path d="M12 16 Q16 11 21 12 Q18 17 12 16 Z" fill="#16302B" />

            {/* Top-right holly corner */}
            <circle cx="322" cy="18" r="2.5" fill="#A61C24" />
            <circle cx="316" cy="15" r="2" fill="#A61C24" />
            <path d="M328 16 Q324 11 319 12 Q322 17 328 16 Z" fill="#16302B" />

            {/* Bottom-left holly corner */}
            <circle cx="18" cy="402" r="2.5" fill="#A61C24" />
            <circle cx="24" cy="405" r="2" fill="#A61C24" />
            <path d="M12 404 Q16 409 21 408 Q18 403 12 404 Z" fill="#16302B" />

            {/* Bottom-right holly corner */}
            <circle cx="322" cy="402" r="2.5" fill="#A61C24" />
            <circle cx="316" cy="405" r="2" fill="#A61C24" />
            <path d="M328 404 Q324 409 319 408 Q322 403 328 404 Z" fill="#16302B" />
          </motion.g>
        </svg>

        {/* Tag Typography */}
        <div className="relative z-10 text-center space-y-5 py-2">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { delay: 0.14, duration: 0.25, ease: [0.16, 1, 0.3, 1] }
            }
            className="print:!transform-none print:!opacity-100"
          >
            <div className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#A61C24]">
              Season’s Greetings
            </div>
            <div className="mt-2 font-display text-2xl font-semibold text-[#16302B] leading-tight">
              To: {nameInput.trim() || 'Someone Special'}
            </div>
          </motion.div>

          {/* Simple ornament divider */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scaleX: 0.5 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { delay: 0.2, duration: 0.26, ease: [0.16, 1, 0.3, 1] }
            }
            className="flex items-center justify-center gap-2 text-[#B88933] print:!transform-none print:!opacity-100"
            aria-hidden="true"
          >
            <span className="h-px w-10 bg-[#D8CFC0]" />
            <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
              <path d="M5 0 L6.3 3.7 L10 5 L6.3 6.3 L5 10 L3.7 6.3 L0 5 L3.7 3.7 Z" />
            </svg>
            <span className="h-px w-10 bg-[#D8CFC0]" />
          </motion.div>

          <motion.p
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { delay: 0.26, duration: 0.28, ease: [0.16, 1, 0.3, 1] }
            }
            className="font-display text-base italic text-[#16302B] leading-relaxed px-2 print:!transform-none print:!opacity-100"
          >
            “{message}”
          </motion.p>

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { delay: 0.32, duration: 0.26, ease: [0.16, 1, 0.3, 1] }
            }
            className="pt-2 print:!transform-none print:!opacity-100"
          >
            <div className="text-xs font-medium text-[#5B6B65]">With holiday cheer,</div>
            <div className="mt-0.5 font-display text-sm font-semibold text-[#A61C24]">
              Your Secret Santa
            </div>
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
}
