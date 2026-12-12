import React from 'react';

interface FlakeSpec {
  left: string;
  size: number;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
  crystal: boolean;
}

const FLAKES: FlakeSpec[] = [
  { left: '4%', size: 10, duration: '15s', delay: '-2s', drift: '18px', opacity: 0.42, crystal: true },
  { left: '11%', size: 4, duration: '12s', delay: '-7s', drift: '-14px', opacity: 0.35, crystal: false },
  { left: '17%', size: 8, duration: '18s', delay: '-5s', drift: '22px', opacity: 0.38, crystal: true },
  { left: '24%', size: 5, duration: '14s', delay: '-11s', drift: '-16px', opacity: 0.32, crystal: false },
  { left: '31%', size: 9, duration: '16s', delay: '-3s', drift: '14px', opacity: 0.36, crystal: true },
  { left: '38%', size: 4, duration: '11s', delay: '-9s', drift: '-12px', opacity: 0.34, crystal: false },
  { left: '46%', size: 10, duration: '19s', delay: '-1s', drift: '20px', opacity: 0.35, crystal: true },
  { left: '53%', size: 4, duration: '13s', delay: '-6s', drift: '-18px', opacity: 0.32, crystal: false },
  { left: '61%', size: 8, duration: '17s', delay: '-13s', drift: '15px', opacity: 0.4, crystal: true },
  { left: '68%', size: 5, duration: '12.5s', delay: '-4s', drift: '-15px', opacity: 0.33, crystal: false },
  { left: '75%', size: 10, duration: '16.5s', delay: '-8s', drift: '21px', opacity: 0.38, crystal: true },
  { left: '82%', size: 4, duration: '13.5s', delay: '-10s', drift: '-14px', opacity: 0.34, crystal: false },
  { left: '89%', size: 9, duration: '15.5s', delay: '-2.5s', drift: '16px', opacity: 0.4, crystal: true },
  { left: '95%', size: 5, duration: '14.5s', delay: '-12s', drift: '-17px', opacity: 0.32, crystal: false },
  { left: '7%', size: 4, duration: '16s', delay: '-14s', drift: '12px', opacity: 0.28, crystal: false },
  { left: '42%', size: 5, duration: '15s', delay: '-15s', drift: '-10px', opacity: 0.28, crystal: false },
  { left: '58%', size: 9, duration: '20s', delay: '-9.5s', drift: '16px', opacity: 0.34, crystal: true },
  { left: '86%', size: 4, duration: '12s', delay: '-6.5s', drift: '-12px', opacity: 0.3, crystal: false },
];

export function SnowArtifacts() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 select-none"
    >
      {FLAKES.map((flake, idx) => (
        <span
          key={idx}
          className="snow-flake absolute -top-6 text-[#9BB0BA]"
          style={
            {
              left: flake.left,
              '--snow-duration': flake.duration,
              '--snow-delay': flake.delay,
              '--snow-drift': flake.drift,
              '--snow-opacity': flake.opacity,
            } as React.CSSProperties
          }
        >
          {flake.crystal ? (
            <svg
              width={flake.size}
              height={flake.size}
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            >
              <line x1="6" y1="1" x2="6" y2="11" />
              <line x1="1.67" y1="3.5" x2="10.33" y2="8.5" />
              <line x1="10.33" y1="3.5" x2="1.67" y2="8.5" />
            </svg>
          ) : (
            <span
              className="block rounded-full bg-current"
              style={{ width: flake.size, height: flake.size }}
            />
          )}
        </span>
      ))}
    </div>
  );
}
