import { COLUMNS, ROWS } from '../../../packages/opening-progress/src';
import { Phase } from './lines';

export type Opening = { words: string; progress: number; percent: number | null };

export const LEAVE_LINE = 'you can leave, it keeps going';

const STEPS: Record<Exclude<Phase, Phase.Ready | Phase.Failed>, Opening> = {
  [Phase.Opening]: { words: 'Starting your project', progress: 0.2, percent: null },
  [Phase.Loading]: { words: 'Opening the editor', progress: 0.7, percent: null },
  [Phase.Stuck]: { words: 'Still loading. This can take a moment.', progress: 0.85, percent: null }
};

export const openingOf = (phase: Exclude<Phase, Phase.Ready | Phase.Failed>): Opening => STEPS[phase];

export const titleOf = (name: string): string => `opening ${name}`.trim();

export const percentLine = (percent: number | null): string => (percent === null ? '' : `${percent}%`);

const STAGE_HEIGHT = 520;
const FACE_CENTRE_Y = 254;

export const stageOf = (width: number) => ({ width, height: STAGE_HEIGHT, cx: width / 2, cy: FACE_CENTRE_Y });

const BAR_MARGIN = 24;
const CELL_GAP = 2;

export const barLayout = (width: number) => {
  const cell = (width - 2 * BAR_MARGIN - (COLUMNS - 1) * CELL_GAP) / COLUMNS;

  return { cell, gap: CELL_GAP, left: BAR_MARGIN, height: ROWS * cell + (ROWS - 1) * CELL_GAP };
};
