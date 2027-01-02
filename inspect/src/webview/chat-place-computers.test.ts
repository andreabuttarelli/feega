import { describe, expect, it } from 'vitest';
import { desktopSections, isChosen, PlaceRowKind, PlaceWhere, placesOf, type PlaceComputer, type PlaceInput, type PlaceSection } from './chat-place';

const NOW = Date.parse('2027-01-02T12:00:00.000Z');
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

const computer = (id: string, over: Partial<PlaceComputer> = {}): PlaceComputer => ({ id, name: `Computer ${id}`, online: true, lastSeenAt: ago(0), projects: [], ...over });

const input = (computers: PlaceComputer[]): PlaceInput => ({ computer: 'This Mac', projects: [{ key: 'a', name: 'shop', icon: null }], cloud: [], signedIn: true, computers, now: NOW });

const others = (sections: PlaceSection[]) => sections.filter((section) => section.computer !== undefined);

describe('the other computers in the place of a new chat', () => {
  it('changes nothing with this computer alone', () => {
    expect(placesOf(input([]))).toEqual(placesOf({ ...input([]), computers: undefined }));
  });

  it('gives each computer its own section, with no project and only its projects, before the Cloud', () => {
    const sections = placesOf(input([computer('b', { projects: [{ key: 'k1', name: 'blog' }] })]));

    expect(sections.map((section) => section.label)).toEqual(['This Mac', 'Computer b', 'Feega Cloud']);
    expect(sections[1].rows).toEqual([
      expect.objectContaining({ kind: PlaceRowKind.Free, where: PlaceWhere.Other, computer: 'b' }),
      { kind: PlaceRowKind.Project, where: PlaceWhere.Other, computer: 'b', key: 'k1', name: 'blog', icon: null }
    ]);
  });

  it('never offers to open a folder on another computer', () => {
    const rows = others(placesOf(input([computer('b')]))).flatMap((section) => section.rows);

    expect(rows.map((row) => row.kind)).not.toContain(PlaceRowKind.Folder);
  });

  it('puts the ones that are on first', () => {
    const sections = others(placesOf(input([computer('b', { online: false }), computer('c')])));

    expect(sections.map((section) => section.computer)).toEqual(['c', 'b']);
  });

  it('keeps one that is off, with when it was last seen and nothing to pick', () => {
    const [off] = others(desktopSections(placesOf(input([computer('b', { online: false, lastSeenAt: ago(60 * 24 * 3), projects: [{ key: 'k1', name: 'blog' }] })]))));

    expect(off).toMatchObject({ label: 'Computer b', off: 'off, last seen 3 days ago', rows: [] });
  });

  it('tells apart computers with the same name, in the same way whatever their order', () => {
    const named = (id: string) => computer(id, { name: 'Studio' });
    const labels = (list: PlaceComputer[]) => Object.fromEntries(others(placesOf(input(list))).map((section) => [section.computer, section.label]));

    expect(labels([named('b'), named('c')])).toEqual({ b: 'Studio', c: 'Studio 2' });
    expect(labels([named('c'), named('b')])).toEqual({ b: 'Studio', c: 'Studio 2' });
  });

  it('tells apart another computer named like this one', () => {
    expect(others(placesOf(input([computer('b', { name: 'This Mac' })])))[0].label).toBe('This Mac 2');
  });

  it('marks only the row of the chosen computer, also when two hold the same project key', () => {
    const sections = placesOf(input([computer('b', { projects: [{ key: 'a', name: 'shop' }] })]));
    const chosen = { where: PlaceWhere.Other, computer: 'b', key: 'a' };
    const marked = sections.flatMap((section) => section.rows).filter((row) => isChosen(row, chosen));

    expect(marked).toEqual([expect.objectContaining({ computer: 'b', key: 'a' })]);
  });
});
