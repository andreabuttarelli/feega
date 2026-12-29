import { describe, expect, it } from 'vitest';
import { ItemKind, type Placement } from '../../../packages/boards/src/model';
import { Clash, applyEdits, diffSheets, isEmpty, type Sheet } from './edits';

const note = (id: string, over: Partial<Placement> = {}): Placement => ({ id, kind: ItemKind.Text, x: 0, y: 0, w: 100, h: 50, author: null, source: `${id}.txt`, ...over });

const base: Sheet = { title: 'Plan', items: [note('a'), note('b', { x: 200 })], versions: { a: 'a1', b: 'b1' } };

const moved = (sheet: Sheet, id: string, x: number): Sheet => ({ ...sheet, items: sheet.items.map((one) => (one.id === id ? { ...one, x } : one)) });
const written = (sheet: Sheet, id: string, version: string): Sheet => ({ ...sheet, versions: { ...sheet.versions, [id]: version } });
const without = (sheet: Sheet, id: string): Sheet => ({ ...sheet, items: sheet.items.filter((one) => one.id !== id), versions: Object.fromEntries(Object.entries(sheet.versions).filter(([key]) => key !== id)) });

const merged = (mine: Sheet, theirs: Sheet) => applyEdits(theirs, diffSheets(base, mine));

describe('two people editing one board', () => {
  it('keeps edits to different items', () => {
    const { sheet, conflicts } = merged(moved(base, 'a', 40), written(base, 'b', 'b2'));

    expect(sheet.items.map((one) => one.x)).toEqual([40, 200]);
    expect(sheet.versions).toEqual({ a: 'a1', b: 'b2' });
    expect(conflicts).toEqual([]);
  });

  it('keeps both texts when the same one was rewritten twice', () => {
    const { sheet, conflicts } = merged(written(base, 'a', 'mine'), written(base, 'a', 'theirs'));
    const copy = sheet.items.find((one) => one.id === conflicts[0].copy)!;

    expect(conflicts).toEqual([{ item: 'a', copy: 'text-theirs', what: Clash.KeptBoth }]);
    expect(sheet.versions).toMatchObject({ a: 'mine', 'text-theirs': 'theirs' });
    expect(copy).toMatchObject({ x: 140, source: 'text-theirs.txt', name: 'a (other version)' });
  });

  it('makes no second copy when the same save arrives twice', () => {
    const edits = diffSheets(base, written(base, 'a', 'mine'));
    const once = applyEdits(written(base, 'a', 'theirs'), edits).sheet;
    const twice = applyEdits(once, edits);

    expect(twice.sheet).toEqual(once);
    expect(twice.conflicts).toEqual([]);
  });

  it('adds an item once when the same save arrives twice', () => {
    const edits = diffSheets(base, { ...base, items: [...base.items, note('c')], versions: { ...base.versions, c: 'c1' } });
    const once = applyEdits(base, edits).sheet;

    expect(applyEdits(once, edits).sheet).toEqual(once);
  });

  it('does not remove a text somebody rewrote meanwhile', () => {
    const { sheet, conflicts } = merged(without(base, 'a'), written(base, 'a', 'theirs'));

    expect(sheet.versions.a).toBe('theirs');
    expect(conflicts[0].what).toBe(Clash.StillThere);
  });

  it('brings back a text I rewrote and somebody removed', () => {
    const { sheet, conflicts } = merged(written(base, 'a', 'mine'), without(base, 'a'));

    expect(sheet.versions.a).toBe('mine');
    expect(conflicts[0].what).toBe(Clash.BroughtBack);
  });
});

it('sees nothing to save in the same board', () => {
  expect(isEmpty(diffSheets(base, base))).toBe(true);
});

it('carries order, title, removal and marks', () => {
  const mark = { idea: 'Calm', state: 'ready' as never };
  const now: Sheet = { title: 'New', items: [note('b', { x: 200, direction: mark }), note('a', { name: 'First', locked: true })], versions: base.versions };

  expect(applyEdits(base, diffSheets(base, now)).sheet).toEqual(now);
  expect(applyEdits(base, diffSheets(base, without(base, 'a'))).sheet).toEqual(without(base, 'a'));
});
