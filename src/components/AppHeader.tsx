import type { User } from 'firebase/auth';
import { LogIn, LogOut } from 'lucide-react';
import type { AppView } from '../types';
import { btn } from '../ui';
import { HolidayCountdowns } from './HolidayCountdowns';
import { WaxSeal } from './illustrations';
import { StringLights } from './StringLights';

interface AppHeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: User | null;
  authReady: boolean;
  savedGiftCount: number;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_TAB =
  'min-h-11 inline-flex items-center rounded-[6px_22px_22px_6px] pl-6 pr-5 font-sans text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-gold';
const NAV_ACTIVE = 'bg-gold text-ink font-bold shadow-[0_3px_0_var(--color-gold-dark)]';
const NAV_IDLE = 'border-2 border-dashed border-pine-edge text-paper font-semibold hover:bg-pine';

export function AppHeader({
  activeView,
  onNavigate,
  user,
  authReady,
  savedGiftCount,
  onSignIn,
  onSignOut,
}: AppHeaderProps) {
  const firstName = user?.displayName?.split(' ')[0] || user?.email || '';
  const initial = (firstName.trim()[0] || '?').toUpperCase();

  return (
    <div className="relative z-20">
      <StringLights />
      <HolidayCountdowns />

      <header className="max-w-6xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <button
          type="button"
          onClick={() => onNavigate('matchmaker')}
          className="flex min-w-0 items-center gap-3 text-left text-paper cursor-pointer"
        >
          <WaxSeal size={46} />
          <span className="font-display text-[22px] leading-tight sm:text-[28px] sm:leading-none">
            Secret Santa <span className="text-gold">Matchmaker</span>
          </span>
        </button>

        <nav aria-label="Primary navigation" className="flex items-center gap-3">
          <button
            type="button"
            aria-current={activeView === 'matchmaker' ? 'page' : undefined}
            onClick={() => onNavigate('matchmaker')}
            className={`${NAV_TAB} ${activeView === 'matchmaker' ? NAV_ACTIVE : NAV_IDLE}`}
          >
            Matchmaker
          </button>
          <button
            type="button"
            aria-current={activeView === 'vault' ? 'page' : undefined}
            onClick={() => onNavigate('vault')}
            className={`${NAV_TAB} ${activeView === 'vault' ? NAV_ACTIVE : NAV_IDLE}`}
          >
            {user ? `Gift Vault (${savedGiftCount})` : 'Gift Vault'}
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {!authReady ? null : user ? (
            <>
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 rounded-full object-cover ring-3 ring-gold"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-gold font-display text-lg text-ink ring-3 ring-candy"
                >
                  {initial}
                </span>
              )}
              <span className="hidden md:inline max-w-[120px] truncate font-semibold text-paper">
                {firstName}
              </span>
              <button type="button" onClick={onSignOut} className={btn('ghostDark', 'pill')}>
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className={btn('ghostLight', 'pill')}
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </header>
    </div>
  );
}
