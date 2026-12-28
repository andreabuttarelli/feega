export enum Shape {
  Circle = 'circle',
  Squircle = 'squircle',
  Pill = 'pill',
  Leaf = 'leaf',
  Tile = 'tile'
}

export enum Tone {
  Orange = 'orange',
  Blue = 'blue',
  Neutral = 'neutral'
}

export type ProjectFace = { shape: Shape; tone: Tone };

const SHAPES = Object.values(Shape);
const TONES = Object.values(Tone);
const HASH_MULTIPLIER = 31;
const HASH_MOD = 1_000_003;

const hashOf = (name: string): number => [...name].reduce((hash, char) => (hash * HASH_MULTIPLIER + char.charCodeAt(0)) % HASH_MOD, 7);

export const faceOf = (project: string): ProjectFace => {
  const hash = hashOf(project);

  return { shape: SHAPES[hash % SHAPES.length], tone: TONES[Math.floor(hash / SHAPES.length) % TONES.length] };
};
