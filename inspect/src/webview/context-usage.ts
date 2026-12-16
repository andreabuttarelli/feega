export type ContextCategory = { name: string; tokens: number };

export type ContextUsage = { used: number; size: number; categories?: ContextCategory[] };

export type ContextRow = { name: string; tokens: number; percent: number; color: string };

export enum Tone {
  Ok = 'ok',
  Warn = 'warn',
  Danger = 'danger'
}

const TONES = [
  { min: 90, tone: Tone.Danger, color: '#ff453a' },
  { min: 70, tone: Tone.Warn, color: '#f5c542' },
  { min: 0, tone: Tone.Ok, color: 'var(--ui-accent)' }
];

export const toneOf = (percent: number) => TONES.find((one) => percent >= one.min)!;

const FREE_COLOR = 'var(--ui-divider)';
const PALETTE = ['var(--ui-accent)', '#8b8bf5', '#4cc38a', '#e5a03c', '#d96b6b', '#5fb5d9'];
const THOUSAND = 1000;
const MILLION = 1_000_000;

export const usedPercent = ({ used, size }: ContextUsage): number => (size > 0 ? Math.min(100, Math.round((used / size) * 100)) : 0);

const trimmed = (value: number) => String(Math.round(value * 10) / 10);

export const compactTokens = (tokens: number): string => {
  if (tokens >= MILLION) {
    return `${trimmed(tokens / MILLION)}M`;
  }

  return tokens >= THOUSAND ? `${trimmed(tokens / THOUSAND)}K` : String(tokens);
};

export function contextRows(usage: ContextUsage): ContextRow[] {
  const known = usage.categories?.length ? usage.categories : [{ name: 'Used', tokens: usage.used }];
  const share = (tokens: number) => (usage.size > 0 ? Math.round((tokens / usage.size) * 100) : 0);
  const parts = known.map((one, at) => ({ ...one, percent: share(one.tokens), color: PALETTE[at % PALETTE.length] }));
  const free = Math.max(0, usage.size - usage.used);

  return [...parts, { name: 'Free space', tokens: free, percent: share(free), color: FREE_COLOR }];
}
