export type Usage = { used: number; size: number };

export type Row = { name: string; tokens: number; percent: number };

export enum Tone {
  Ok = 'ok',
  Warn = 'warn',
  Danger = 'danger'
}

const TONES = [
  { from: 90, tone: Tone.Danger },
  { from: 70, tone: Tone.Warn },
  { from: 0, tone: Tone.Ok }
];

const THOUSAND = 1000;
const MILLION = 1_000_000;
const WHOLE = 100;

export const numberShown = (percent: number): boolean => percent >= TONES[1].from;

export const toneOf = (percent: number): Tone => TONES.find((one) => percent >= one.from)!.tone;

export const usedPercent = ({ used, size }: Usage): number => (size > 0 ? Math.min(WHOLE, Math.round((used / size) * WHOLE)) : 0);

const trimmed = (value: number): string => String(Math.round(value * 10) / 10);

export const compactTokens = (tokens: number): string => {
  if (tokens >= MILLION) {
    return `${trimmed(tokens / MILLION)}M`;
  }

  return tokens >= THOUSAND ? `${trimmed(tokens / THOUSAND)}K` : String(tokens);
};

export const contextRows = (usage: Usage): Row[] => {
  const share = (tokens: number) => (usage.size > 0 ? Math.round((tokens / usage.size) * WHOLE) : 0);
  const free = Math.max(0, usage.size - usage.used);

  return [
    { name: 'Used', tokens: usage.used, percent: share(usage.used) },
    { name: 'Free space', tokens: free, percent: share(free) }
  ];
};
