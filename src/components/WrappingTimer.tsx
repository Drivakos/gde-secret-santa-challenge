import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Pause, Play, RotateCcw, SkipForward, X } from 'lucide-react';
import type { GiftShape } from '../types';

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

function ShapeIllustration({ shape }: { shape: GiftShape }) {
  if (shape === 'bottle') {
    return (
      <svg viewBox="0 0 28 28" className="w-6 h-6 text-[#A61C24] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 3h6v4l2.5 3.5V24a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 8.5 24V10.5L11 7V3Z" />
        <path d="M10.5 14.5h7" />
      </svg>
    );
  }
  if (shape === 'soft') {
    return (
      <svg viewBox="0 0 28 28" className="w-6 h-6 text-[#A61C24] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8c3-1.5 13-1.5 16 0 1.5 3 1.5 9 0 12-3 1.5-13 1.5-16 0-1.5-3-1.5-9 0-12Z" />
        <path d="M10 11.5c2.5 1 5.5 1 8 0" />
      </svg>
    );
  }
  if (shape === 'awkward') {
    return (
      <svg viewBox="0 0 28 28" className="w-6 h-6 text-[#A61C24] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 3 23 9l-2 13-11 2-5-9 9-12Z" />
        <path d="M9.5 14.5 19 11" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" className="w-6 h-6 text-[#A61C24] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4.5" y="7.5" width="19" height="16" rx="2" />
      <path d="M14 7.5v16M4.5 13.5h19" />
      <path d="M14 7.5c-2.2-3-5-2.5-5 0s5 0 5 0Zm0 0c2.2-3 5-2.5 5 0s-5 0-5 0Z" />
    </svg>
  );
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

  return (
    <section
      aria-label="Gift wrapping timer"
      className="bg-white border border-[#E6DFD5] rounded-2xl p-4 sm:p-5"
    >
      {/* Top row: Gift name + shape switcher + close */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EFEAE2]">
        <div className="flex items-center gap-2.5 min-w-0">
          <ShapeIllustration shape={shape} />
          <div className="min-w-0">
            <div className="text-xs text-[#5B6B65]">
              Wrapping guide · <span className="font-medium text-[#16302B]">{SHAPE_CONFIG[shape].label} shape</span>
            </div>
            <div className="text-sm font-semibold text-[#16302B] truncate max-w-[260px] sm:max-w-[340px]">
              {giftTitle}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className="flex items-center gap-1 p-0.5 bg-[#FAF8F5] border border-[#E6DFD5] rounded-lg"
            role="group"
            aria-label="Gift shape"
          >
            {SHAPE_ORDER.map((option) => {
              const active = shape === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => selectShape(option)}
                  className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#16302B] text-white'
                      : 'text-[#4A5D57] hover:text-[#16302B]'
                  }`}
                >
                  {SHAPE_CONFIG[option].label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close wrapping timer"
            className="p-1.5 rounded-lg text-[#5B6B65] hover:text-[#16302B] hover:bg-[#FAF8F5] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Active step + live clock */}
      <div className="py-3.5">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#A61C24]">
              {isComplete
                ? 'All steps complete'
                : !hasStarted && !isRunning
                  ? `Ready to wrap · Step ${stepIndex + 1} of ${steps.length}`
                  : `Step ${stepIndex + 1} of ${steps.length}`}
            </div>
            <div className="text-base font-semibold text-[#16302B] mt-0.5">
              {isComplete
                ? 'Wrapped, tagged, and ready for Secret Santa!'
                : `Step ${stepIndex + 1}: ${activeStep.title}`}
            </div>
          </div>

          <div className="font-mono text-2xl font-semibold tabular-nums text-[#16302B] shrink-0">
            {formatClock(secondsLeft)}
          </div>
        </div>

        {/* Compositor-only progress bar */}
        <div className="mt-3 h-1.5 w-full rounded-full bg-[#EFEAE2] overflow-hidden">
          <motion.div
            className="h-full w-full bg-[#A61C24] origin-left"
            initial={false}
            animate={{ scaleX: progressRatio }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.25, ease: 'easeOut' }}
          />
        </div>
      </div>

      {/* Compact 3-step list */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {steps.map((step, idx) => {
          const done = isComplete || idx < stepIndex;
          const current = !isComplete && idx === stepIndex;
          return (
            <button
              key={step.title}
              type="button"
              onClick={() => jumpToStep(idx)}
              className={`text-left px-3 py-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                current
                  ? 'border-[#16302B] bg-[#FAF8F5] text-[#16302B]'
                  : done
                    ? 'border-[#E6DFD5] bg-[#FAF8F5]/60 text-[#5B6B65]'
                    : 'border-[#E6DFD5] bg-white text-[#5B6B65] hover:bg-[#FAF8F5]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-medium">
                <span className="truncate">
                  Step {idx + 1}
                </span>
                <span className="font-mono tabular-nums shrink-0 flex items-center gap-1">
                  {done && <Check className="w-3 h-3 text-[#16302B]" aria-hidden="true" />}
                  {formatDurationLabel(step.durationSec)}
                </span>
              </div>
              <div className="mt-0.5 truncate text-[11px]">{step.title}</div>
            </button>
          );
        })}
      </div>

      {/* Controls */}
      <div className="mt-3 pt-3 border-t border-[#EFEAE2] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {!isComplete && (
            <button
              type="button"
              onClick={handleToggleRun}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !hasStarted && !isRunning
                  ? 'bg-[#A61C24] hover:bg-[#8E161D]'
                  : 'bg-[#16302B] hover:bg-[#1E4039]'
              }`}
            >
              {isRunning ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{hasStarted ? 'Resume' : 'Start Timer'}</span>
                </>
              )}
            </button>
          )}

          {!isComplete && (
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9D1C5] bg-white hover:bg-[#F3EFE9] text-[#16302B] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{stepIndex < steps.length - 1 ? 'Next step' : 'Finish'}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleRestart}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9D1C5] bg-white hover:bg-[#F3EFE9] text-[#16302B] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Restart</span>
        </button>
      </div>
    </section>
  );
}
