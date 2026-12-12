import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Coffee, Gift, Sparkles } from 'lucide-react';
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
  const visibleSteps = MATCHMAKING_STEPS.slice(0, clampedStep);
  const progressFraction = clampedStep / MATCHMAKING_STEPS.length;
  const activeMessage = MATCHMAKING_STEPS[clampedStep - 1];
  const cleanName = recipientName?.trim();

  return (
    <motion.section
      aria-label="Finding gift recommendations"
      aria-live="polite"
      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: isFinishing ? 0.65 : 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="bg-white border border-[#E6DFD5] rounded-2xl p-6 sm:p-8 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#A61C24] mb-1.5">
            <Coffee className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Peppermint Espresso Concierge</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{vibe} vibe</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Max €{Math.round(budget)}</span>
          </div>

          <h2 className="text-2xl font-semibold text-[#16302B] leading-tight">
            {cleanName ? `Matching gifts for ${cleanName}` : 'Matching thoughtful gifts'}
          </h2>
        </div>

        <div className="font-mono text-xs font-medium tabular-nums text-[#5B6B65] pt-1">
          Step {clampedStep} of {MATCHMAKING_STEPS.length}
        </div>
      </div>

      {/* Smooth Progress Bar (compositor scaleX) */}
      <div>
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={MATCHMAKING_STEPS.length}
          aria-valuenow={clampedStep}
          aria-label="Gift matchmaking progress"
          className="h-1.5 w-full rounded-full bg-[#EFEAE2] overflow-hidden"
        >
          <motion.div
            className="h-full w-full bg-[#A61C24] origin-left"
            initial={{ scaleX: 1 / MATCHMAKING_STEPS.length }}
            animate={{ scaleX: progressFraction }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
            }
          />
        </div>

        {/* Highlighted Rotating Active Message */}
        <div className="mt-4 rounded-xl border border-[#E6DFD5] bg-[#FAF8F5] px-4 py-3.5 flex items-center gap-3 min-h-[54px]">
          <span className="w-7 h-7 rounded-lg bg-[#A61C24] text-white flex items-center justify-center shrink-0">
            {clampedStep >= 8 ? (
              <Gift className="w-4 h-4" aria-hidden="true" />
            ) : (
              <motion.span
                className="inline-flex"
                animate={prefersReducedMotion ? undefined : { rotate: 360 }}
                transition={{ duration: 3, repeat: Infinity, ease: 'linear' }}
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              </motion.span>
            )}
          </span>

          <div className="min-w-0 flex-1 overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.p
                key={clampedStep}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="text-sm sm:text-base font-semibold text-[#16302B] leading-snug"
              >
                {activeMessage}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Progressively Revealed Step Tracker */}
      <ol className="space-y-2.5 pt-1 border-t border-[#F0EAE0]">
        <AnimatePresence initial={false}>
          {visibleSteps.map((label, idx) => {
            const stepNumber = idx + 1;
            const isComplete = stepNumber < clampedStep || isFinishing;
            const isCurrent = stepNumber === clampedStep && !isFinishing;

            return (
              <motion.li
                key={stepNumber}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-3 pt-1"
              >
                <span
                  aria-hidden="true"
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-mono tabular-nums shrink-0 transition-colors ${
                    isComplete
                      ? 'bg-[#16302B] text-white'
                      : 'border border-[#A61C24] text-[#A61C24] bg-[#FDF2F2]'
                  }`}
                >
                  {isComplete ? (
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                  ) : (
                    <span>{stepNumber}</span>
                  )}
                </span>

                <span
                  className={`text-xs sm:text-sm leading-snug transition-colors ${
                    isCurrent
                      ? 'text-[#16302B] font-semibold'
                      : isComplete
                        ? 'text-[#5B6B65]'
                        : 'text-[#6C7A74]'
                  }`}
                >
                  {label}
                </span>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </motion.section>
  );
}
