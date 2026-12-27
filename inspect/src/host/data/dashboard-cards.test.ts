import { describe, expect, it } from 'vitest';
import { columnsAtPointer, widerBy } from './card-columns';
import { addCard, columnsOfSpan, moveCard, removeCard, resizeCard, spanOfColumns, updateCard, type Edited } from './dashboard-cards';

const spec = () => ({ title: 'Leads', blocks: [{ kind: 'markdown', text: 'a' }, { kind: 'markdown', text: 'b', span: 6 }, { kind: 'markdown', text: 'c' }] });
const blocksOf = (edited: Edited) => (edited.ok ? (edited.spec.blocks as { text: string; span?: number; title?: string }[]) : []);
const texts = (edited: Edited) => blocksOf(edited).map((b) => b.text);

describe('card edits', () => {
  it('updates one card and keeps the others as they were', () => {
    const done = updateCard(spec(), 1, { text: 'B', title: 'Second' });

    expect(texts(done)).toEqual(['a', 'B', 'c']);
    expect(blocksOf(done)[1].title).toBe('Second');
    expect(blocksOf(done)[1].span).toBe(6);
  });

  it('drops a key set to null', () => {
    expect(blocksOf(updateCard(spec(), 1, { span: null }))[1]).not.toHaveProperty('span');
  });

  it('refuses a card that is not there', () => {
    expect(updateCard(spec(), 7, { text: 'x' })).toEqual({ ok: false, problem: 'There is no card 7. The view has 3 cards, numbered from 0' });
  });

  it('moves a card to a place', () => {
    expect(texts(moveCard(spec(), 2, 0))).toEqual(['c', 'a', 'b']);
  });

  it('adds a card at the end or at a place', () => {
    expect(texts(addCard(spec(), { kind: 'markdown', text: 'd' }))).toEqual(['a', 'b', 'c', 'd']);
    expect(texts(addCard(spec(), { kind: 'markdown', text: 'd' }, 1))).toEqual(['a', 'd', 'b', 'c']);
  });

  it('removes a card and hands it back, so it can be put back', () => {
    const done = removeCard(spec(), 1);

    expect(texts(done)).toEqual(['a', 'c']);
    expect(done.ok && done.removed).toMatchObject({ text: 'b' });
  });

  it('will not remove the last card', () => {
    expect(removeCard({ title: 'x', blocks: [{ kind: 'markdown', text: 'a' }] }, 0)).toEqual({ ok: false, problem: 'A view keeps at least one card. Delete the view instead' });
  });

  it('resizes by columns, one to four', () => {
    expect(spanOfColumns(1)).toBe(3);
    expect(spanOfColumns(4)).toBe(12);
    expect(spanOfColumns(9)).toBe(12);
    expect(columnsOfSpan(6)).toBe(2);
    expect(columnsOfSpan(4)).toBe(1);
    expect(columnsOfSpan(12)).toBe(4);
    expect(blocksOf(resizeCard(spec(), 0, 2))[0].span).toBe(6);
  });
});

describe('resizing by the right edge', () => {
  it('snaps the pointer to a whole number of columns of the grid', () => {
    expect(columnsAtPointer(100 + 250, 100, 1000)).toBe(1);
    expect(columnsAtPointer(100 + 520, 100, 1000)).toBe(2);
    expect(columnsAtPointer(100 + 760, 100, 1000)).toBe(3);
    expect(columnsAtPointer(100 + 5000, 100, 1000)).toBe(4);
    expect(columnsAtPointer(10, 100, 1000)).toBe(1);
  });

  it('goes wider or narrower by one column and stops at the ends', () => {
    expect(widerBy(6, 1)).toBe(9);
    expect(widerBy(6, -1)).toBe(3);
    expect(widerBy(12, 1)).toBe(12);
    expect(widerBy(3, -1)).toBe(3);
  });
});
