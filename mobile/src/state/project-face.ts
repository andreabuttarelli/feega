import { FACES } from '../ui/agent-face';
import { SHAPE_IDS } from './face-shapes';

export enum Tone {
  Orange = 'orange',
  Blue = 'blue',
  Neutral = 'neutral'
}

export type Look = { shape: string; tone: Tone; face: string };

const TONES = Object.values(Tone);
const FACE_NAMES = Object.keys(FACES);

export function looksOf(projects: string[]): Record<string, Look> {
  const ordered = [...new Set(projects)].sort();

  return Object.fromEntries(
    ordered.map((name, at) => [name, { shape: SHAPE_IDS[at % SHAPE_IDS.length], tone: TONES[at % TONES.length], face: FACE_NAMES[at % FACE_NAMES.length] }])
  );
}
