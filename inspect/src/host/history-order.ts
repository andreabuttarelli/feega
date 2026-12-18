import { basename } from 'node:path';
import type { Change } from './file-edits';

export enum Direction {
  Undo = 'undo',
  Redo = 'redo'
}

export type Reach = { key: string; undo: number | null; redo: number | null };

const SIGN: Record<Direction, number> = { [Direction.Undo]: 1, [Direction.Redo]: -1 };

const timeOf = (reach: Reach, direction: Direction) => (direction === Direction.Undo ? reach.undo : reach.redo);

export function nextOf(reaches: Reach[], current: string, direction: Direction): string | null {
  const ready = reaches.filter((reach) => timeOf(reach, direction) !== null);
  const best = ready.reduce<Reach | null>((kept, reach) => {
    if (!kept) {
      return reach;
    }
    const gap = (timeOf(reach, direction)! - timeOf(kept, direction)!) * SIGN[direction];

    return gap > 0 || (gap === 0 && reach.key === current) ? reach : kept;
  }, null);

  return best?.key ?? null;
}

const NO_ELEMENT = 'element';
const VERB: Record<Direction, string> = { [Direction.Undo]: 'Undid', [Direction.Redo]: 'Redid' };

const elementOf = (change: Change) => basename(change.at.split(':')[0]).replace(/\.[^.]+$/, '') || NO_ELEMENT;

export function noteOf(direction: Direction, change: Change, project: string | null): string {
  const where = [change.page, project && `(${project})`].filter(Boolean).join(' ');

  return `${VERB[direction]}: ${change.prop} on ${elementOf(change)}${where ? ` · ${where}` : ''}`;
}
