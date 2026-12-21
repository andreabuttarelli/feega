import { describe, expect, it } from 'vitest';
import { ResultKind, type BlockResult, type DashboardResult } from '../host/data/dashboard-run';
import { DEFAULT_CONTROLS } from '../host/data/dashboard-controls';
import { hasNoRows } from './dashboard-empty';

const dash = (blocks: BlockResult[]): DashboardResult => ({ id: 'a', title: 'A', description: '', controls: null, state: DEFAULT_CONTROLS, options: {}, blocks, at: 0 });
const table = (rows: unknown[], extra = {}) => ({ kind: ResultKind.Table, title: '', columns: ['id'], rows, ...extra }) as unknown as BlockResult;

describe('a view that shows no rows', () => {
  it('is one whose tables are all empty', () => {
    expect(hasNoRows(dash([table([]), table([])]))).toBe(true);
  });

  it('is not one with a row, a chart or no blocks at all', () => {
    expect(hasNoRows(dash([table([{ id: 1 }])]))).toBe(false);
    expect(hasNoRows(dash([table([]), { kind: ResultKind.Metric, title: 'n', value: 0, delta: null, spark: null } as BlockResult]))).toBe(false);
    expect(hasNoRows(dash([]))).toBe(false);
  });

  it('is not an empty table you can add a row to', () => {
    expect(hasNoRows(dash([table([], { writable: { key: ['id'], columns: ['t'], ops: ['create'], types: {} } })]))).toBe(false);
  });

  it('is not a view that failed to load', () => {
    expect(hasNoRows(dash([{ kind: ResultKind.Error, title: 'x', message: 'boom' } as unknown as BlockResult]))).toBe(false);
  });
});
