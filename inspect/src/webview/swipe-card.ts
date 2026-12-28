import type { Brief } from '../../../packages/swipe-model/src';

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
  project: string;
  brief?: Brief;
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
