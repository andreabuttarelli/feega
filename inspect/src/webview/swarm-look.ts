import { Meter, METERS, type Mood } from '../swarm/mood';

const HEX = /^#([0-9a-f]{6})$/i;
const LIGHT_LUMA = 0.62;
const DARK_INK = '#1a1f33';
const LIGHT_INK = '#fff';
const RED = 0.2126;
const GREEN = 0.7152;
const BLUE = 0.0722;
const CHANNEL_MAX = 255;

export function inkOf(color: string): string {
  const hex = HEX.exec(color)?.[1];
  if (!hex) {
    return LIGHT_INK;
  }
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16) / CHANNEL_MAX);

  return RED * r + GREEN * g + BLUE * b > LIGHT_LUMA ? DARK_INK : LIGHT_INK;
}

export const METER_COLOR: Record<Meter, string> = {
  [Meter.Patience]: '#3d7bff',
  [Meter.Satisfaction]: '#1fa971',
  [Meter.Frustration]: '#ef476f',
  [Meter.Confusion]: '#e8b400'
};

export const moodTitle = (mood: Mood): string => METERS.map((meter) => `${meter} ${Math.round(mood[meter])}`).join(' · ');

export const heatOf = (frustration: number): number => Math.min(1, Math.max(0, frustration / 100));
