import type { Scene } from '../../../packages/swipe-model/src/pixel-scene';

export enum Tone {
  Orange = 'orange',
  Blue = 'blue'
}

export enum Verdict {
  Apply = 'apply',
  Skip = 'skip'
}

export type Chip = { label: string; tone: Tone };

export type CardView = {
  scene: Scene;
  seed: string;
  color: string;
  agent: string;
  title: string;
  chips: readonly Chip[];
  meta: readonly string[];
  pr?: string;
  tag?: string;
  summary?: string;
  before?: string;
  after?: string;
  file?: string;
  progress: number;
  left: number;
};
