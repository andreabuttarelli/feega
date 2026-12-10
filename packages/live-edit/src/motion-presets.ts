import type { Json } from './prop-syntax';

export enum Preset {
  Linear = 'linear',
  EaseIn = 'ease-in',
  EaseOut = 'ease-out',
  EaseInOut = 'ease-in-out',
  Standard = 'standard',
  ExpoOut = 'expo-out',
  ExpoInOut = 'expo-in-out'
}

export type PresetRow = { id: Preset; label: string; css: string; framer: string; bezier: number[] | null };

const bezier = (id: Preset, label: string, points: number[]): PresetRow => ({ id, label, css: `cubic-bezier(${points.join(', ')})`, framer: `[${points.join(', ')}]`, bezier: points });

export const PRESETS: PresetRow[] = [
  { id: Preset.Linear, label: 'Linear', css: 'linear', framer: '"linear"', bezier: null },
  { id: Preset.EaseIn, label: 'Ease in', css: 'ease-in', framer: '"easeIn"', bezier: null },
  { id: Preset.EaseOut, label: 'Ease out', css: 'ease-out', framer: '"easeOut"', bezier: null },
  { id: Preset.EaseInOut, label: 'Ease in out', css: 'ease-in-out', framer: '"easeInOut"', bezier: null },
  bezier(Preset.Standard, 'Standard', [0.4, 0, 0.2, 1]),
  bezier(Preset.ExpoOut, 'Expo out', [0.16, 1, 0.3, 1]),
  bezier(Preset.ExpoInOut, 'Expo in out', [0.87, 0, 0.13, 1])
];

const FRAMER_NAME: Partial<Record<Preset, string>> = { [Preset.Linear]: 'linear', [Preset.EaseIn]: 'easeIn', [Preset.EaseOut]: 'easeOut', [Preset.EaseInOut]: 'easeInOut' };
const BEZIER_CALL = /^cubic-bezier\(([^)]*)\)$/;
const TOLERANCE = 0.0001;

export const presetRow = (id: Preset): PresetRow => PRESETS.find((p) => p.id === id)!;

const sameCurve = (a: number[], b: number[]) => a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) < TOLERANCE);

const pointsOf = (call: string): number[] | null => {
  const inside = BEZIER_CALL.exec(call.trim().toLowerCase())?.[1];
  return inside ? inside.split(',').map(Number) : null;
};

export function presetOfCss(easing: string): Preset | null {
  const word = easing.trim().toLowerCase();
  const points = pointsOf(word);
  return PRESETS.find((p) => p.css === word || (points && p.bezier && sameCurve(points, p.bezier)))?.id ?? null;
}

export function presetOfFramer(value: Json | undefined): Preset | null {
  if (typeof value === 'string') {
    return PRESETS.find((p) => FRAMER_NAME[p.id] === value)?.id ?? null;
  }
  const points = Array.isArray(value) && value.every((n) => typeof n === 'number') ? (value as number[]) : null;
  return PRESETS.find((p) => points && p.bezier && sameCurve(points, p.bezier))?.id ?? null;
}
