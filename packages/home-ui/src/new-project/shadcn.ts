import type { Look } from './model';

const HEX_DIGITS = 16;
const CHANNELS = [1, 3, 5];
const SECONDARY_SHARE = 0.05;
const RING_SHARE = 0.55;
const PX_PER_REM = 16;
const DESTRUCTIVE = '#e5484d';

const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), HEX_DIGITS);

const hexOf = (value: number) => Math.round(value).toString(HEX_DIGITS).padStart(2, '0');

export const mixed = (from: string, to: string, share: number) => `#${CHANNELS.map((at) => hexOf(channel(from, at) * (1 - share) + channel(to, at) * share)).join('')}`;

const rem = (px: number) => `${px / PX_PER_REM}rem`;

export const shadcnTokens = (look: Look): Record<string, string> => {
  const { page, surface, ink, muted, accent, onAccent, line, spot } = look.palette;
  const soft = mixed(page, ink, SECONDARY_SHARE);

  return {
    '--background': page,
    '--foreground': ink,
    '--card': surface,
    '--card-foreground': ink,
    '--popover': surface,
    '--popover-foreground': ink,
    '--primary': accent,
    '--primary-foreground': onAccent,
    '--secondary': soft,
    '--secondary-foreground': ink,
    '--muted': soft,
    '--muted-foreground': muted,
    '--accent': soft,
    '--accent-foreground': ink,
    '--destructive': DESTRUCTIVE,
    '--border': line,
    '--chart-1': spot,
    '--input': line,
    '--ring': mixed(page, muted, RING_SHARE),
    '--radius': rem(look.radius)
  };
};

export const shadcnCss = (look: Look) => `:root {\n${Object.entries(shadcnTokens(look))
  .map(([name, value]) => `  ${name}: ${value};`)
  .join('\n')}\n}\n`;
