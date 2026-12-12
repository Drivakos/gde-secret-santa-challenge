import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Coffee } from 'lucide-react';
import { eyebrowClass, pinePanelClass } from '../ui';
import { Sleigh } from './illustrations';
import type { GiftVibe } from '../types';

export const MATCHMAKING_STEPS: readonly string[] = [
  'Analyzing information about the recipient...',
  'Understanding their interests and personality...',
  'Finding personalized gift ideas...',
  'Exploring unique and creative options...',
  'Selecting the best gift option #1...',
  'Selecting the best gift option #2...',
  'Selecting the best gift option #3...',
  'Preparing your personalized gift recommendations...',
];

interface MatchmakingLoaderProps {
  currentStep: number; // 1..8
  recipientName?: string;
  budget: number;
  vibe: GiftVibe;
  isFinishing?: boolean;
}

export function MatchmakingLoader({
  currentStep,
  recipientName,
  budget,
  vibe,
  isFinishing = false,
}: MatchmakingLoaderProps) {
  const prefersReducedMotion = useReducedMotion();
  const clampedStep = Math.max(1, Math.min(MATCHMAKING_STEPS.length, currentStep));
  const progressFraction = clampedStep / MATCHMAKING_STEPS.length;
  const activeMessage = MATCHMAKING_STEPS[clampedStep - 1];
  const cleanName = recipientName?.trim();

  const percent = Math.round(progressFraction * 100);

  return (
    <motion.section
      aria-label="Finding gift recommendations"
      aria-live="polite"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: isFinishing ? 0.65 : 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className={`${pinePanelClass} px-6 py-8 sm:px-9`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`${eyebrowClass} mb-2 flex flex-wrap items-center gap-2 text-gold`}>
            <Coffee className="w-4 h-4" aria-hidden="true" />
            <span>Peppermint Espresso Concierge</span>
            <span aria-hidden="true">·</span>
            <span>{vibe} vibe</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Max €{Math.round(budget)}</span>
          </p>
          <h2 className="text-3xl leading-tight text-paper sm:text-[40px]">
            {cleanName ? (
              <>
                Matching gifts for <span className="text-gold">{cleanName}</span>
              </>
            ) : (
              'Matching thoughtful gifts'
            )}
          </h2>
        </div>
        <span className="rounded-full border-2 border-pine-line bg-night px-4 py-1.5 font-mono font-bold tabular-nums text-frost">
          Step {clampedStep} of {MATCHMAKING_STEPS.length}
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={MATCHMAKING_STEPS.length}
        aria-valuenow={clampedStep}
        aria-label="Gift matchmaking progress"
        className="relative mb-3 mt-10 h-[26px] rounded-full border-[3px] border-paper bg-night"
      >
        <motion.div
          className="candy-cane absolute inset-y-[3px] left-[3px] rounded-full"
          initial={false}
          animate={{ width: `calc(${percent}% - 6px)` }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        />
        <motion.div
          aria-hidden="true"
          className="absolute -top-[26px]"
          initial={false}
          animate={{ left: `calc(${percent}% - 52px)` }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <Sleigh />
        </motion.div>
      </div>

      <div className="mb-7 min-h-[28px] overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.p
            key={clampedStep}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="text-lg text-frost"
          >
            {activeMessage}
          </motion.p>
        </AnimatePresence>
      </div>

      <p className={`${eyebrowClass} mb-3.5 text-mint`}>The elves’ advent board</p>
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {MATCHMAKING_STEPS.map((label, idx) => {
          const stepNumber = idx + 1;
          const isComplete = stepNumber < clampedStep || isFinishing;
          const isCurrent = stepNumber === clampedStep && !isFinishing;
          const isRevealed = stepNumber <= clampedStep;

          return (
            <li
              key={stepNumber}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex min-h-[124px] flex-col justify-between gap-2.5 rounded-xl p-3.5 transition-all duration-300 ${
                isComplete
                  ? 'border-2 border-paper-line bg-paper text-ink-soft'
                  : isCurrent
                    ? '-translate-y-1 border-[3px] border-gold bg-candy font-semibold text-white shadow-[0_0_0_4px_rgb(242_193_78/0.25),0_12px_24px_rgb(0_0_0/0.4)]'
                    : 'border-2 border-dashed border-pine-edge bg-pine-deep text-frost'
              }`}
            >
              {isComplete ? (
                <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="11" fill="var(--color-holly)" />
                  <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="var(--color-paper)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <span aria-hidden="true" className="font-display text-[34px] leading-none">
                  {stepNumber}
                </span>
              )}
              <span className="text-[15px] leading-snug">{isRevealed ? label : 'Behind this door…'}</span>
            </li>
          );
        })}
      </ol>
    </motion.section>
  );
}
