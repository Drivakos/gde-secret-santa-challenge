import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Pause, Play, RotateCcw, SkipForward, X } from 'lucide-react';
import type { GiftShape } from '../types';
import { btn, eyebrowClass } from '../ui';
import { Present } from './illustrations';

interface WrapStep {
  title: string;
  durationSec: number;
}

const SHAPE_CONFIG: Record<
  GiftShape,
  {
    label: string;
    steps: WrapStep[];
  }
> = {
  box: {
    label: 'Box',
    steps: [
      { title: 'Measure & cut the paper', durationSec: 45 },
      { title: 'Fold crisp corners and tape', durationSec: 90 },
      { title: 'Tie ribbon & stick the tag', durationSec: 45 },
    ],
  },
  bottle: {
    label: 'Bottle',
    steps: [
      { title: 'Roll paper & trim cylinder', durationSec: 45 },
      { title: 'Pleat base & fan the neck', durationSec: 90 },
      { title: 'Cinch collar bow & add tag', durationSec: 30 },
    ],
  },
  soft: {
    label: 'Soft',
    steps: [
      { title: 'Fold neatly & size paper pouch', durationSec: 45 },
      { title: 'Pinch seams & tape flat', durationSec: 75 },
      { title: 'Seal top fold & attach tag', durationSec: 30 },
    ],
  },
  awkward: {
    label: 'Awkward',
    steps: [
      { title: 'Measure generous paper tent', durationSec: 45 },
      { title: 'Tuck edges & tape in sections', durationSec: 105 },
      { title: 'Gather top with twine & tag', durationSec: 45 },
    ],
  },
};

const SHAPE_ORDER: GiftShape[] = ['box', 'bottle', 'soft', 'awkward'];

function formatDurationLabel(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins === 0) return `${rem}s`;
  if (rem === 0) return `${mins}m`;
  return `${mins}m ${rem}s`;
}

function formatClock(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

interface WrappingTimerProps {
  giftTitle: string;
  initialShape: GiftShape;
  onClose: () => void;
}

export function WrappingTimer({ giftTitle, initialShape, onClose }: WrappingTimerProps) {
  const prefersReducedMotion = useReducedMotion();
  const [shape, setShape] = useState<GiftShape>(initialShape);
  const [stepIndex, setStepIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(SHAPE_CONFIG[initialShape].steps[0].durationSec);
  const [isRunning, setIsRunning] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [isComplete, setIsComplete] = useState(false);

  // Reset timer in paused state when opened or when a different gift/shape is selected
  useEffect(() => {
    setShape(initialShape);
    setStepIndex(0);
    setSecondsLeft(SHAPE_CONFIG[initialShape].steps[0].durationSec);
    setIsRunning(false);
    setHasStarted(false);
    setIsComplete(false);
  }, [giftTitle, initialShape]);

  const steps = SHAPE_CONFIG[shape].steps;
  const activeStep = steps[stepIndex];

  useEffect(() => {
    if (!isRunning || isComplete) return;

    const timerId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;

        if (stepIndex < steps.length - 1) {
          const nextIdx = stepIndex + 1;
          setStepIndex(nextIdx);
          return steps[nextIdx].durationSec;
        }

        setIsRunning(false);
        setIsComplete(true);
        return 0;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [isRunning, isComplete, stepIndex, steps]);

  function selectShape(nextShape: GiftShape) {
    setShape(nextShape);
    setStepIndex(0);
    setSecondsLeft(SHAPE_CONFIG[nextShape].steps[0].durationSec);
    setIsRunning(false);
    setHasStarted(false);
    setIsComplete(false);
  }

  function jumpToStep(idx: number) {
    setStepIndex(idx);
    setSecondsLeft(steps[idx].durationSec);
    setIsComplete(false);
  }

  function handleNextStep() {
    if (stepIndex < steps.length - 1) {
      const nextIdx = stepIndex + 1;
      setStepIndex(nextIdx);
      setSecondsLeft(steps[nextIdx].durationSec);
      setIsComplete(false);
    } else {
      setSecondsLeft(0);
      setIsRunning(false);
      setIsComplete(true);
    }
  }

  function handleToggleRun() {
    if (isRunning) {
      setIsRunning(false);
    } else {
      setHasStarted(true);
      setIsRunning(true);
    }
  }

  function handleRestart() {
    setStepIndex(0);
    setSecondsLeft(steps[0].durationSec);
    setIsComplete(false);
    setIsRunning(false);
    setHasStarted(false);
  }

  const progressRatio = isComplete
    ? 1
    : Math.max(0, Math.min(1, 1 - secondsLeft / activeStep.durationSec));

  // Wreath ring around the clock
  const RING = 2 * Math.PI * 88;

  return (
    <section
      aria-label="Gift wrapping timer"
      className="rounded-[28px] border-[3px] border-night bg-holly p-5 text-paper shadow-[0_0_0_4px_var(--color-gold),0_30px_60px_rgb(0_0_0/0.5)] sm:p-7"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Present shape={shape} size={52} />
          <div className="min-w-0">
            <h2 className="text-[28px] leading-tight">Wrap it up</h2>
            <p className="max-w-[340px] truncate text-base text-frost">{giftTitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close wrapping timer"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/25 transition-colors hover:bg-black/40 cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div role="group" aria-label="Gift shape" className="mt-5 grid grid-cols-4 gap-2">
        {SHAPE_ORDER.map((option) => {
          const active = shape === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => selectShape(option)}
              className={`min-h-11 rounded-xl font-bold transition-colors cursor-pointer ${
                active
                  ? 'border-[3px] border-gold bg-paper text-holly'
                  : 'border-2 border-holly-edge bg-black/20 text-paper hover:bg-black/30'
              }`}
            >
              {SHAPE_CONFIG[option].label}
            </button>
          );
        })}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-6">
        <div className="relative mx-auto h-[190px] w-[190px] shrink-0 sm:mx-0">
          <svg width="190" height="190" viewBox="0 0 210 210" aria-hidden="true">
            <circle cx="105" cy="105" r="88" fill="none" stroke="#0B3B2F" strokeWidth="22" />
            <motion.circle
              cx="105"
              cy="105"
              r="88"
              fill="none"
              stroke="#4FD1A5"
              strokeWidth="22"
              strokeLinecap="round"
              strokeDasharray={RING}
              transform="rotate(-90 105 105)"
              initial={false}
              animate={{ strokeDashoffset: RING * (1 - progressRatio) }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.25, ease: 'easeOut' }}
            />
            <circle cx="105" cy="17" r="9" fill="var(--color-candy)" />
            <circle cx="118" cy="22" r="7" fill="var(--color-candy)" />
            <path d="M80 14c8-8 18-6 22 2-8 2-16 2-22-2zM130 14c-8-8-18-6-22 2 8 2 16 2 22-2z" fill="#2E8B57" />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-[42px] font-bold tabular-nums">{formatClock(secondsLeft)}</span>
            <span className="font-mono text-[13px] font-bold uppercase tracking-[0.1em] text-mint">
              {isComplete ? 'Done!' : `Step ${stepIndex + 1} of ${steps.length}`}
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-[1_1_220px]">
          <p className={`${eyebrowClass} text-gold`}>
            {isComplete
              ? 'All steps complete'
              : !hasStarted && !isRunning
                ? `Ready to wrap · ${SHAPE_CONFIG[shape].label} shape`
                : `${SHAPE_CONFIG[shape].label} shape`}
          </p>
          <p className="mb-3 mt-1 text-xl font-bold leading-snug">
            {isComplete
              ? 'Wrapped, tagged, and ready for Secret Santa!'
              : `Step ${stepIndex + 1}: ${activeStep.title}`}
          </p>
          <ol className="space-y-2">
            {steps.map((step, idx) => {
              const done = isComplete || idx < stepIndex;
              const current = !isComplete && idx === stepIndex;
              return (
                <li key={step.title}>
                  <button
                    type="button"
                    aria-current={current ? 'step' : undefined}
                    onClick={() => jumpToStep(idx)}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[15px] transition-colors cursor-pointer ${
                      current
                        ? 'bg-paper font-bold text-holly'
                        : done
                          ? 'bg-black/20 text-mint line-through'
                          : 'border-[1.5px] border-dashed border-holly-edge text-frost hover:bg-black/15'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {done && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                      Step {idx + 1} · {step.title}
                    </span>
                    <span className="shrink-0 font-mono font-bold tabular-nums">
                      {formatDurationLabel(step.durationSec)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        {!isComplete && (
          <button type="button" onClick={handleToggleRun} className={btn('gold', 'lg')}>
            {isRunning ? (
              <>
                <Pause className="w-5 h-5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-5 h-5" aria-hidden="true" />
                <span>{hasStarted ? 'Resume' : 'Start the timer'}</span>
              </>
            )}
          </button>
        )}
        {!isComplete && (
          <button
            type="button"
            onClick={handleNextStep}
            className="inline-flex min-h-13 items-center gap-2 rounded-2xl bg-paper px-6 font-bold text-holly transition-colors hover:bg-paper-2 cursor-pointer"
          >
            <SkipForward className="w-5 h-5" aria-hidden="true" />
            <span>{stepIndex < steps.length - 1 ? 'Next step' : 'Finish'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleRestart}
          className="inline-flex min-h-13 items-center gap-2 rounded-2xl border-2 border-mint px-6 font-bold text-paper transition-colors hover:bg-black/20 cursor-pointer"
        >
          <RotateCcw className="w-5 h-5" aria-hidden="true" />
          <span>Restart</span>
        </button>
      </div>
    </section>
  );
}
