// Shared class strings for the North Pole Night Post look.
// Colors come from the @theme tokens in src/index.css.

type ButtonVariant =
  | 'candy' // main action, red
  | 'gold' // highlight action
  | 'holly' // confirm / selected
  | 'outline' // secondary on paper
  | 'outlineCandy' // secondary on paper, red
  | 'danger' // destructive on paper
  | 'ghostDark' // secondary on the dark night ground
  | 'ghostLight' // outlined in cream on the night ground
  | 'kraft' // small actions on a kraft gift tag
  | 'kraftOutline';

type ButtonSize = 'sm' | 'md' | 'lg' | 'pill';

const BASE =
  'inline-flex items-center justify-center gap-2 font-sans font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-gold';

const SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 rounded-lg text-sm',
  md: 'min-h-11 px-4 rounded-xl text-[15px]',
  lg: 'min-h-13 px-6 rounded-2xl text-base',
  pill: 'min-h-11 px-5 rounded-full text-[15px]',
};

const VARIANTS: Record<ButtonVariant, string> = {
  candy:
    'bg-candy text-white border-2 border-candy-dark shadow-[0_3px_0_var(--color-candy-deep)] hover:bg-candy-dark',
  gold: 'bg-gold text-ink shadow-[0_3px_0_var(--color-gold-dark)] hover:bg-gold-light',
  holly: 'bg-holly text-paper border-2 border-holly hover:bg-holly-dark',
  outline: 'bg-field text-holly border-2 border-holly-line hover:bg-holly-soft',
  outlineCandy: 'bg-transparent text-candy border-2 border-candy hover:bg-candy-soft',
  danger: 'bg-transparent text-candy-dark border-2 border-candy-line hover:bg-candy-soft',
  ghostDark: 'bg-transparent text-paper border-2 border-pine-edge hover:bg-pine',
  ghostLight: 'bg-transparent text-paper border-2 border-paper hover:bg-pine',
  kraft: 'bg-kraft-ink text-paper hover:bg-ink',
  kraftOutline: 'bg-transparent text-kraft-ink border-2 border-kraft-ink hover:bg-kraft-ink hover:text-paper',
};

export function btn(variant: ButtonVariant, size: ButtonSize = 'md'): string {
  return `${BASE} ${SIZES[size]} ${VARIANTS[variant]}`;
}

/** Text input, select and textarea on paper. */
export const fieldClass =
  'w-full min-h-12 rounded-xl border-2 border-paper-line bg-field px-3.5 py-2.5 font-sans text-base text-ink placeholder:text-ink-muted/75 transition-colors focus:border-candy focus:outline-3 focus:outline-offset-1 focus:outline-gold';

/** Typewriter field label on paper. */
export const labelClass =
  'block mb-1.5 font-mono text-[13px] font-bold uppercase tracking-[0.08em] text-ink-muted';

/** Small typewriter eyebrow above a heading. */
export const eyebrowClass = 'font-mono text-sm font-bold uppercase tracking-[0.14em]';

/** Error banner. */
export const alertClass =
  'rounded-xl border-2 border-candy-line bg-candy-soft px-4 py-3 text-[15px] font-medium text-candy-dark';

/** Dark pine panel on the night ground. */
export const pinePanelClass = 'rounded-[28px] border-2 border-pine-line bg-pine';

/** Cream paper card. */
export const paperCardClass = 'rounded-3xl bg-paper text-ink shadow-[0_18px_40px_rgb(0_0_0/0.35)]';
