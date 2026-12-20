import type { Cell, Row } from './data-model';
import { isRecord } from './spec-kit';

export const CELL_MAX_CHARS = 10_000;
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F‪-‮⁦-⁩]/g;

const clean = (text: string) => text.replace(CONTROL_CHARS, '').slice(0, CELL_MAX_CHARS);

function cellOf(value: unknown): Cell {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'boolean') {
    return value;
  }

  return clean(typeof value === 'string' ? value : (JSON.stringify(value) ?? ''));
}

export function rowsOf(value: unknown, fn: string): Row[] {
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error(`${fn} must return a list of objects, one per row`);
  }

  return value.map((row) => Object.fromEntries(Object.entries(row).map(([name, cell]) => [clean(name), cellOf(cell)])));
}
