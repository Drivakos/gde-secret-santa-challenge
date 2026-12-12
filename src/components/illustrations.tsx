import type { GiftShape } from '../types';

// Decorative SVGs for the festive theme. All are aria-hidden.

export function WaxSeal({ size = 52, letter }: { size?: number; letter?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 52 52" aria-hidden="true" className="shrink-0">
      <path
        d="M26 3l5 4 6-1 2 6 6 3-2 6 3 5-5 4 0 6-6 1-3 6-6-2-6 2-3-6-6-1 0-6-5-4 3-5-2-6 6-3 2-6 6 1z"
        fill="var(--color-candy)"
        stroke="var(--color-candy-dark)"
        strokeWidth="2"
      />
      {letter ? (
        <text x="26" y="34" textAnchor="middle" fontFamily="Shrikhand" fontSize="22" fill="var(--color-paper)">
          {letter}
        </text>
      ) : (
        <path
          d="M17 22h18v14H17zM15 18h22v5H15zM26 18v18M26 18c-3-6-9-5-7-1 2 3 7 1 7 1 0 0 5 2 7-1 2-4-4-5-7 1"
          fill="none"
          stroke="var(--color-paper)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function Snowflake({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M12 2l-2 2M12 2l2 2M12 22l-2-2M12 22l2-2"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function NorthPoleStamp() {
  return (
    <div
      aria-hidden="true"
      className="flex h-[108px] w-[92px] rotate-[4deg] flex-col items-center justify-center gap-1 rounded border-[3px] border-dashed border-candy bg-candy-soft"
    >
      <svg width="46" height="52" viewBox="0 0 46 52">
        <path d="M23 3l9 13h-5l9 12h-5l10 14H5l10-14h-5l9-12h-5z" fill="var(--color-holly)" />
        <rect x="20" y="42" width="6" height="7" fill="var(--color-ink-muted)" />
        <circle cx="23" cy="3" r="3" fill="var(--color-gold)" />
      </svg>
      <span className="font-mono text-[11px] font-bold text-candy-dark">NORTH POLE</span>
    </div>
  );
}

export function SecretEnvelope() {
  return (
    <svg width="300" height="190" viewBox="0 0 300 190" aria-hidden="true" className="h-auto w-full max-w-[300px]">
      <rect x="20" y="40" width="260" height="140" rx="10" fill="var(--color-paper)" />
      <path d="M20 50l130 80 130-80" fill="none" stroke="var(--color-paper-line)" strokeWidth="4" />
      <path d="M20 40h260l-130 86z" fill="var(--color-paper-2)" stroke="var(--color-paper-line)" strokeWidth="3" />
      <circle cx="150" cy="118" r="26" fill="var(--color-candy)" stroke="var(--color-candy-dark)" strokeWidth="4" />
      <text x="150" y="127" textAnchor="middle" fontFamily="Shrikhand" fontSize="26" fill="var(--color-paper)">
        S
      </text>
      <path d="M60 22l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="var(--color-gold)" />
      <path d="M250 8l3 6 6 1-5 4 2 7-6-4-6 4 2-7-5-4 6-1z" fill="var(--color-gold)" />
      <text x="236" y="172" fontFamily="Courier Prime" fontWeight="700" fontSize="13" fill="var(--color-candy-dark)">
        SHHH…
      </text>
    </svg>
  );
}

export function SantaHatAvatar({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <circle cx="32" cy="32" r="31" fill="var(--color-paper)" />
      <path d="M14 30c0-12 8-20 18-20 8 0 14 4 18 10l6-2-2 8H14z" fill="var(--color-candy)" />
      <circle cx="58" cy="17" r="5" fill="#FFFFFF" stroke="var(--color-paper-line)" />
      <rect x="12" y="28" width="40" height="7" rx="3.5" fill="#FFFFFF" stroke="var(--color-paper-line)" />
      <circle cx="25" cy="42" r="2.4" fill="var(--color-ink)" />
      <circle cx="39" cy="42" r="2.4" fill="var(--color-ink)" />
      <path d="M18 48c4 10 24 10 28 0-4 3-24 3-28 0z" fill="#FFFFFF" stroke="var(--color-paper-line)" />
    </svg>
  );
}

export function Stocking({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 72) / 56} viewBox="0 0 56 72" aria-hidden="true" className="shrink-0">
      <path
        d="M10 4h30v36l12 12c6 6 2 18-8 18-4 0-7-2-10-5L12 52c-2-2-2-4-2-6z"
        fill="var(--color-candy)"
        stroke="var(--color-candy-dark)"
        strokeWidth="2.5"
      />
      <rect x="6" y="2" width="38" height="14" rx="4" fill="#FFFFFF" stroke="var(--color-paper-line)" strokeWidth="2" />
    </svg>
  );
}

export function VaultDial({ size = 120 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" className="shrink-0">
      <circle cx="60" cy="60" r="56" fill="#3B4A43" stroke="#C9A24A" strokeWidth="6" />
      <circle cx="60" cy="60" r="40" fill="#24332D" stroke="#C9A24A" strokeWidth="3" />
      <path d="M60 26v68M26 60h68M36 36l48 48M84 36L36 84" stroke="#C9A24A" strokeWidth="5" strokeLinecap="round" />
      <circle cx="60" cy="60" r="12" fill="var(--color-candy)" stroke="var(--color-paper)" strokeWidth="3" />
      <circle cx="60" cy="8" r="5" fill="var(--color-gold)" />
      <circle cx="112" cy="60" r="5" fill="var(--color-gold)" />
      <circle cx="60" cy="112" r="5" fill="var(--color-gold)" />
      <circle cx="8" cy="60" r="5" fill="var(--color-gold)" />
    </svg>
  );
}

export function Sleigh() {
  return (
    <svg width="64" height="40" viewBox="0 0 64 40" aria-hidden="true">
      <path d="M4 26h40c6 0 10-6 10-14h4c0 12-6 20-14 20H8z" fill="var(--color-candy)" stroke="var(--color-paper)" strokeWidth="2" />
      <path d="M2 34h46c4 0 6-2 8-4" fill="none" stroke="var(--color-gold)" strokeWidth="3" strokeLinecap="round" />
      <rect x="14" y="10" width="14" height="14" rx="2" fill="#4FD1A5" />
      <rect x="26" y="6" width="12" height="18" rx="2" fill="var(--color-gold)" />
      <path d="M21 10v14M32 6v18" stroke="var(--color-candy)" strokeWidth="2" />
    </svg>
  );
}

export function SnowDrift() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 180"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[140px] w-full"
    >
      <path d="M0 90 C180 40 300 120 480 80 S800 30 980 85 S1300 50 1440 70 V180 H0Z" fill="#E9F1EE" />
      <path d="M0 130 C220 90 380 150 620 120 S1000 90 1180 130 S1380 110 1440 120 V180 H0Z" fill="#FFFFFF" />
      <path d="M110 92l22-50 22 50zM96 112l36-56 36 56zM1250 74l20-46 20 46zM1236 94l34-52 34 52z" fill="var(--color-holly)" />
    </svg>
  );
}

// Present drawings per wrapping shape: a paper body and a red ribbon.
const PRESENT_PATHS: Record<GiftShape, { body: string; ribbon: string }> = {
  box: {
    body: 'M16 46h88v72H16zM10 32h100v16H10z',
    ribbon: 'M60 32v86M10 40h100M60 32c-10-18-30-14-22-2 6 8 22 2 22 2s16 6 22-2c8-12-12-16-22 2',
  },
  bottle: {
    body: 'M48 8h24v20c14 6 20 16 20 30v54a8 8 0 01-8 8H36a8 8 0 01-8-8V58c0-14 6-24 20-30z',
    ribbon: 'M42 34c8 5 28 5 36 0M60 34c-8-12-24-10-18 0M60 34c8-12 24-10 18 0',
  },
  soft: {
    body: 'M16 54c0-14 14-22 44-22s44 8 44 22v46c0 12-14 18-44 18s-44-6-44-18z',
    ribbon: 'M16 76c30 8 58 8 88 0M60 32c-8-12-24-10-18 0 4 4 18 0 18 0s14 4 18 0c6-10-10-12-18 0',
  },
  awkward: {
    body: 'M18 118l12-62 30-32 18 30 24 12-8 52z',
    ribbon: 'M60 24l-6 94M30 70l70-4',
  },
};

export const SHAPE_TINT: Record<GiftShape, string> = {
  box: 'bg-candy',
  bottle: 'bg-wrap-bottle',
  soft: 'bg-holly',
  awkward: 'bg-wrap-awkward',
};

export function Present({ shape, size = 96 }: { shape: GiftShape; size?: number }) {
  const p = PRESENT_PATHS[shape];
  return (
    <svg width={size} height={(size * 128) / 120} viewBox="0 0 120 128" aria-hidden="true">
      <path d={p.body} fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinejoin="round" />
      {/* Ink-outlined gold ribbon so it reads on every panel tint and on the cream box. */}
      <path d={p.ribbon} fill="none" stroke="var(--color-ink)" strokeWidth="9.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d={p.ribbon} fill="none" stroke="var(--color-gold)" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
