export type Finding = {
  readonly title: string;
  readonly selector: string;
  readonly value: string;
  readonly why?: string;
  readonly fix?: string;
  readonly penalty: number;
};

import type { Metrics } from './metrics';

export type Check = { readonly penalty: number; readonly note: string; readonly findings: readonly Finding[] };

export type CategoryId = 'typography' | 'colour' | 'spacing' | 'hierarchy' | 'consistency' | 'accessibility' | 'layout' | 'sections' | 'copy' | 'slop' | 'craft' | 'clutter';

export type Category = {
  readonly id: CategoryId;
  readonly label: string;
  readonly weight: number;
  readonly score: number;
  readonly reason: string;
  readonly findings: readonly Finding[];
  readonly rules?: { readonly total: number; readonly flagged: number };
};

export type Grade = {
  readonly url: string;
  readonly title: string;
  readonly viewport: number;
  readonly score: number;
  readonly letter: string;
  readonly categories: readonly Category[];
  readonly elements: number;
  readonly metrics?: Metrics;
  readonly partial?: boolean;
  readonly gate?: { readonly factor: number; readonly reason: string; readonly before: number; readonly slopFactor?: number };
};
