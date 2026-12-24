import { Phase } from './lines';

export type Opening = { words: string; progress: number; percent: number | null };

export const LEAVE_LINE = 'you can leave, it keeps going';

const STEPS: Record<Exclude<Phase, Phase.Ready | Phase.Failed>, Opening> = {
  [Phase.Opening]: { words: 'Starting your project', progress: 0.2, percent: null },
  [Phase.Loading]: { words: 'Opening the editor', progress: 0.7, percent: null },
  [Phase.Stuck]: { words: 'Still loading. This can take a moment.', progress: 0.85, percent: null }
};

export const openingOf = (phase: Exclude<Phase, Phase.Ready | Phase.Failed>): Opening => STEPS[phase];

export const barCells = (progress: number, cells: number): number => Math.round(Math.min(1, Math.max(0, progress)) * cells);

export const titleOf = (name: string): string => `opening ${name}`.trim();

export const percentLine = (percent: number | null): string => (percent === null ? '' : `${percent}%`);

const STAGE_HEIGHT = 300;

export const stageOf = (width: number) => ({ width, height: STAGE_HEIGHT, cx: width / 2, cy: STAGE_HEIGHT / 2 });
