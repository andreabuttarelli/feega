import { FACES } from '../ui/agent-face';
import { FACE_COLORS, FEEGO_COLOR } from './face-colors';
import { SHAPE_IDS } from './face-shapes';

export type Look = { shape: number; color: number; face: number; seed: number };

export type Looks = Record<string, Look>;

const FACE_COUNT = Object.keys(FACES).length;

const countOf = (looks: Looks, field: 'shape' | 'color' | 'face', size: number): number[] => {
  const counts = Array<number>(size).fill(0);
  Object.values(looks).forEach((look) => counts[look[field]]++);

  return counts;
};

const leastUsed = (counts: number[], avoid: number[], banned: (slot: number) => boolean): number => {
  const slots = counts.map((count, slot) => ({ count, slot })).filter(({ slot }) => !avoid.includes(slot) && !banned(slot));

  return slots.reduce((best, one) => (one.count < best.count ? one : best), slots[0]).slot;
};

const neighboursOf = (looks: Looks, name: string): Look[] => {
  const known = Object.keys(looks).sort();
  const before = known.filter((one) => one < name).pop();
  const after = known.find((one) => one > name);

  return [before, after].filter((one): one is string => one !== undefined).map((one) => looks[one]);
};

export function withLooks(looks: Looks, projects: string[]): Looks {
  const next = { ...looks };

  [...new Set(projects)].filter((name) => !(name in next)).sort().forEach((name) => {
    const near = neighboursOf(next, name);
    const shape = leastUsed(countOf(next, 'shape', SHAPE_IDS.length), near.map((look) => look.shape), () => false);
    const color = leastUsed(countOf(next, 'color', FACE_COLORS.length), near.map((look) => look.color), (slot) => slot === FEEGO_COLOR && SHAPE_IDS[shape] === 'circle');
    const face = leastUsed(countOf(next, 'face', FACE_COUNT), near.map((look) => look.face), () => false);
    next[name] = { shape, color, face, seed: Object.keys(next).length };
  });

  return next;
}
