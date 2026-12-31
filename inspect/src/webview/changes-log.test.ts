import { describe, expect, it } from 'vitest';
import type { ChangeEntryRow, CheckpointRow } from '../messages';
import { byLine, sectionsOf } from './changes-log';

const point = (ref: string, at: number): CheckpointRow => ({ ref, title: ref, line: '', reason: 'pause', at, pages: [], files: 0 });
const entry = (id: string, at: number, extra: Partial<ChangeEntryRow> = {}): ChangeEntryRow => ({ id, title: id, line: null, who: 'you', pages: [], files: [], at, undo: true, shotIds: [], ...extra });

describe('sectionsOf', () => {
  it('puts a change under the first checkpoint taken after it', () => {
    const sections = sectionsOf([point('a', 100), point('b', 200)], [entry('x', 50), entry('y', 150)]);

    expect(sections.map((one) => [one.checkpoint?.ref, one.entries.map((e) => e.id)])).toEqual([
      ['b', ['y']],
      ['a', ['x']]
    ]);
  });

  it('keeps changes made since the last checkpoint on top, without a checkpoint', () => {
    const sections = sectionsOf([point('a', 100)], [entry('x', 50), entry('late', 300)]);

    expect(sections[0].checkpoint).toBeNull();
    expect(sections[0].entries.map((e) => e.id)).toEqual(['late']);
  });

  it('lists the newest change first inside a section', () => {
    const [section] = sectionsOf([point('a', 100)], [entry('x', 10), entry('y', 90)]);

    expect(section.entries.map((e) => e.id)).toEqual(['y', 'x']);
  });

  it('shows a checkpoint with no change under it', () => {
    expect(sectionsOf([point('a', 100)], []).map((one) => one.checkpoint?.ref)).toEqual(['a']);
  });

  it('shows nothing when there is nothing', () => {
    expect(sectionsOf([], [])).toEqual([]);
  });
});

describe('byLine', () => {
  it('says who and the pages, in plain words', () => {
    expect(byLine(entry('x', 1, { who: 'Feego', pages: ['/sources', '/'] }))).toBe('your agent, sources and home');
  });

  it('says only who when no page is known', () => {
    expect(byLine(entry('x', 1, { who: 'you' }))).toBe('you');
  });
});
