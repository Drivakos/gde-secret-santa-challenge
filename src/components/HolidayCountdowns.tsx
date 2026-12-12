import { useEffect, useState } from 'react';
import { Snowflake } from 'lucide-react';

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isToday: boolean;
}

function getNextTarget(monthIndex: number, dayOfMonth: number, now: Date): { target: Date; isToday: boolean } {
  const year = now.getFullYear();
  const isToday = now.getMonth() === monthIndex && now.getDate() === dayOfMonth;
  let target = new Date(year, monthIndex, dayOfMonth, 0, 0, 0, 0);
  if (!isToday && now.getTime() >= target.getTime()) {
    target = new Date(year + 1, monthIndex, dayOfMonth, 0, 0, 0, 0);
  }
  return { target, isToday };
}

function computeCountdown(monthIndex: number, dayOfMonth: number, now: Date): CountdownParts {
  const { target, isToday } = getNextTarget(monthIndex, dayOfMonth, now);
  if (isToday) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isToday: true };
  }
  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, isToday: false };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatCountdown(parts: CountdownParts, todayLabel: string): string {
  if (parts.isToday) {
    return todayLabel;
  }
  return `${parts.days}d ${pad2(parts.hours)}h ${pad2(parts.minutes)}m ${pad2(parts.seconds)}s`;
}

export function HolidayCountdowns() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const christmasEve = computeCountdown(11, 24, now);
  const newYearsDay = computeCountdown(0, 1, now);

  return (
    <div
      aria-label="Holiday countdowns"
      className="bg-[#16302B] text-[#FAF8F5] border-b border-[#25463F]"
    >
      <div className="max-w-6xl mx-auto px-6 py-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 text-xs">
        <div className="flex items-center gap-2 text-[#D6E2DF] font-medium">
          <Snowflake className="w-3.5 h-3.5 text-[#F3C6C9] shrink-0" aria-hidden="true" />
          <span>Holiday Countdowns</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[#C7D6D1]">Christmas Eve</span>
            <span className="font-mono font-semibold tabular-nums text-white tracking-tight">
              {formatCountdown(christmasEve, 'Tonight!')}
            </span>
          </div>

          <span className="text-[#4B6B64] hidden sm:inline" aria-hidden="true">
            ·
          </span>

          <div className="flex items-center gap-2">
            <span className="text-[#C7D6D1]">New Year’s Day</span>
            <span className="font-mono font-semibold tabular-nums text-white tracking-tight">
              {formatCountdown(newYearsDay, 'Today!')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
