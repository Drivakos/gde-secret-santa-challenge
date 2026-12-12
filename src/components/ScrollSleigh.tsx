import React, { useEffect } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';

// Drawing size: the svg viewBox is 274x90 and renders 260px wide from the sm breakpoint, 170px below it.
const VIEWBOX_RATIO = 90 / 274;
const SM_BREAKPOINT = 640;
// Runners sit at viewBox y=64 of a box spanning -10..80, so 82% down the drawing.
const RUNNER_SHARE = 74 / 90;

// Flight path. The sleigh starts small and high on the left and grows as it comes in to land.
const START_SCALE = 0.55;
const START_LEFT = 12;
const START_TOP = 92;
// Landing spot on the SnowDrift footer: centred at 60% of the width (clear of its trees),
// runners this many px above the viewport bottom, sunk a little into the front snow bank.
const LAND_CENTER_SHARE = 0.6;
const LAND_RUNNER_OFFSET = 52;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

function sledSize(viewportWidth: number) {
  const width = viewportWidth >= SM_BREAKPOINT ? 260 : 170;
  return { width, height: width * VIEWBOX_RATIO };
}

const REINDEER_BROWN = '#8B5A3C';
const ANTLER = '#E9D2A6';

function Reindeer({ legSwing, rudolph = false }: { legSwing: MotionValue<number>; rudolph?: boolean }) {
  const backSwing = useTransform(legSwing, (v) => -v);
  const legStyle = (rotate: MotionValue<number>) =>
    ({ rotate, transformBox: 'fill-box', transformOrigin: 'top center' }) as const;

  return (
    <g>
      <motion.g style={legStyle(backSwing)}>
        <path d="M-12 4l-6 14M-7 5l-2 14" stroke={REINDEER_BROWN} strokeWidth="2.5" strokeLinecap="round" />
      </motion.g>
      <motion.g style={legStyle(legSwing)}>
        <path d="M9 4l7 13M13 3l9 11" stroke={REINDEER_BROWN} strokeWidth="2.5" strokeLinecap="round" />
      </motion.g>
      <path d="M-18 -3l-5 -3" stroke={REINDEER_BROWN} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="0" cy="0" rx="18" ry="7.5" fill={REINDEER_BROWN} />
      <path d="M12 -3c4-6 7-10 10-13" stroke={REINDEER_BROWN} strokeWidth="6" strokeLinecap="round" />
      <ellipse cx="25" cy="-17" rx="7" ry="4.5" fill={REINDEER_BROWN} />
      <path
        d="M21 -20l-3 -9m0 0l-4 -3m4 3l2 -5M25 -21l1 -9m0 0l-3 -4m3 4l4 -3"
        stroke={ANTLER}
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="26" cy="-18.5" r="1" fill="var(--color-ink)" />
      <circle
        cx="32"
        cy="-16.5"
        r={rudolph ? 2.6 : 1.6}
        fill={rudolph ? 'var(--color-candy)' : 'var(--color-ink)'}
        className={rudolph ? 'twinkle' : undefined}
      />
      <path d="M-4 -6h12" stroke="var(--color-gold)" strokeWidth="2.5" strokeLinecap="round" />
    </g>
  );
}

function SleighDrawing({ legSwing }: { legSwing: MotionValue<number> }) {
  return (
    <svg viewBox="-34 -10 274 90" className="w-[170px] sm:w-[260px] h-auto overflow-visible drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
      {/* Stardust trail */}
      <g fill="var(--color-gold)">
        <circle cx="-6" cy="60" r="2.2" opacity="0.8" />
        <circle cx="-16" cy="56" r="1.6" opacity="0.6" />
        <circle cx="-25" cy="61" r="1.2" opacity="0.4" />
        <circle cx="-32" cy="55" r="0.9" opacity="0.25" />
      </g>

      {/* Reins */}
      <path d="M80 30 Q118 26 150 38 M168 36 Q186 30 200 34" stroke="var(--color-gold)" strokeWidth="1.4" fill="none" />

      {/* Gift sack */}
      <path d="M16 36c-6-14 2-26 14-26s18 12 12 26z" fill="var(--color-kraft)" stroke="var(--color-kraft-line)" strokeWidth="1.5" />
      <path d="M24 13c4 2 8 2 12 0" stroke="var(--color-candy)" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="22" y="2" width="9" height="9" rx="1.5" fill="var(--color-holly-edge)" transform="rotate(-12 26 6)" />

      {/* Santa */}
      <ellipse cx="57" cy="31" rx="13" ry="12" fill="var(--color-candy)" />
      <path d="M66 28l15 2" stroke="var(--color-candy)" strokeWidth="6" strokeLinecap="round" />
      <circle cx="82" cy="30" r="3" fill="var(--color-paper)" />
      <circle cx="59" cy="13" r="7" fill="#F6D2B5" />
      <path d="M52 15c0 9 4 13 8 13s8-4 8-12c-3 2-6 3-8 3s-5-1-8-4z" fill="var(--color-paper)" />
      <path d="M52 10c1-7 6-11 12-10 4 1 8 4 10 9-4-2-7-2-9-1z" fill="var(--color-candy)" />
      <rect x="51" y="8" width="16" height="4" rx="2" fill="var(--color-paper)" />
      <circle cx="75" cy="10" r="2.6" fill="var(--color-paper)" />

      {/* Sleigh body and runners */}
      <path
        d="M10 34h86q8 0 8-9h6q0 31-22 31H22q-12 0-12-12z"
        fill="var(--color-candy)"
        stroke="var(--color-gold)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M16 42h76" stroke="var(--color-gold)" strokeWidth="1.5" strokeDasharray="3 4" />
      <path d="M28 56v8M78 56v8" stroke="var(--color-gold)" strokeWidth="2.5" />
      <path d="M2 64h92c8 0 12-4 14-10" stroke="var(--color-gold)" strokeWidth="3.5" strokeLinecap="round" fill="none" />

      {/* Team */}
      <g transform="translate(150 44)">
        <Reindeer legSwing={legSwing} />
      </g>
      <g transform="translate(202 40)">
        <Reindeer legSwing={legSwing} rudolph />
      </g>
    </svg>
  );
}

export function ScrollSleigh() {
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.6 });

  const viewportW = useMotionValue(typeof window === 'undefined' ? 1280 : window.innerWidth);
  const viewportH = useMotionValue(typeof window === 'undefined' ? 800 : window.innerHeight);
  useEffect(() => {
    const onResize = () => {
      viewportW.set(window.innerWidth);
      viewportH.set(window.innerHeight);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [viewportW, viewportH]);

  // How far into the flight we are, and how much "in the air" motion is left (fades to 0 on landing).
  const flight = useTransform(progress, (p) => clamp01(p));
  const airborne = useTransform(flight, (p) => 1 - easeOutCubic(clamp01((p - 0.7) / 0.3)));

  const x = useTransform([flight, viewportW], ([p, w]: number[]) => {
    const landLeft = w * LAND_CENTER_SHARE - sledSize(w).width / 2;
    return START_LEFT + (landLeft - START_LEFT) * easeInOutSine(p);
  });
  const y = useTransform([flight, airborne, viewportW, viewportH], ([p, air, w, h]: number[]) => {
    const landTop = h - LAND_RUNNER_OFFSET - sledSize(w).height * RUNNER_SHARE;
    const glide = START_TOP + (landTop - START_TOP) * p ** 1.6;
    return glide + Math.sin(p * Math.PI * 7) * 26 * air;
  });
  const scale = useTransform(flight, (p) => START_SCALE + (1 - START_SCALE) * easeInOutSine(p));
  // Nose tilts with the bob while flying and levels out on touchdown.
  const rotate = useTransform([flight, airborne], ([p, air]: number[]) => Math.cos(p * Math.PI * 7) * 6 * air);
  const legSwing = useTransform([flight, airborne], ([p, air]: number[]) => Math.sin(p * 260) * 22 * air);

  if (reduceMotion) {
    // No scroll motion: park it on the footer at the bottom of the page.
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[38px] left-[60%] z-[1] -translate-x-1/2 select-none"
      >
        <SleighDrawing legSwing={legSwing} />
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1] select-none overflow-hidden">
      <motion.div
        className="absolute left-0 top-0 will-change-transform"
        style={{ x, y, scale, originX: 0, originY: 0 }}
      >
        <motion.div style={{ rotate }}>
          <SleighDrawing legSwing={legSwing} />
        </motion.div>
      </motion.div>
    </div>
  );
}
