import { describe, expect, it } from 'vitest';
import { Kind } from '@feega/live-edit/design-system';
import type { DesignItem } from '../messages';
import { Section, pageSizeOf, affectedOf, editOf, groupsOf, placeOf, placesLabel, placeParts, seeMoreLabel, tokenEditOf, usesShown, USES_SHOWN } from './design-groups';

const item = (id: string, kind: Kind, extra: Partial<DesignItem> = {}): DesignItem => ({ id, kind, value: id.split(':')[1], count: 1, uses: [], ...extra });

describe('groupsOf', () => {
  it('groups by kind in the panel order and skips empty kinds', () => {
    const groups = groupsOf([item('radius:8px', Kind.Radius), item('colour:#fff', Kind.Colour), item('colour:#000', Kind.Colour)]);

    expect(groups.map((g) => [g.title, g.items.length])).toEqual([['Colours', 2], ['Radii', 1]]);
  });

  it('titles font sizes and tokens of no known kind, after the rest', () => {
    const groups = groupsOf([item('other:--x', Kind.Other, { token: '--x' }), item('size:--text-lead', Kind.Size, { token: '--text-lead' }), item('colour:#fff', Kind.Colour)]);

    expect(groups.map((g) => g.title)).toEqual(['Colours', 'Font sizes', 'Other']);
  });

  it('keeps the order of the items inside a group', () => {
    expect(groupsOf([item('colour:#b', Kind.Colour), item('colour:#a', Kind.Colour)])[0].items.map((i) => i.id)).toEqual(['colour:#b', 'colour:#a']);
  });
});

describe('raw colours', () => {
  it('go in their own group after the tokens when both exist', () => {
    const groups = groupsOf([item('colour:#fff', Kind.Colour), item('--ink', Kind.Colour, { token: '--ink' }), item('radius:8px', Kind.Radius)]);

    expect(groups.map((g) => [g.title, g.items.map((i) => i.id)])).toEqual([['Colours', ['--ink']], ['Raw colours', ['colour:#fff']], ['Radii', ['radius:8px']]]);
  });
});

describe('placesLabel', () => {
  it('counts places', () => {
    expect([placesLabel(0), placesLabel(1), placesLabel(12)]).toEqual(['unused', '1 place', '12 places']);
  });
});

describe('placeOf', () => {
  it('formats a place as file:line:col', () => {
    expect(placeOf({ file: 'src/a.css', line: 3, col: 9, text: 'x', part: '' })).toBe('src/a.css:3:9');
  });
});

describe('affectedOf', () => {
  const uses = [
    { file: 'a.css', line: 1, col: 1, text: 'x', part: 'size' },
    { file: 'a.css', line: 2, col: 1, text: 'y', part: 'weight' }
  ];

  it('lists every place for a plain value', () => {
    expect(affectedOf(item('colour:#fff', Kind.Colour, { uses }), {})).toHaveLength(2);
  });

  it('lists only the places of the parts being changed', () => {
    expect(affectedOf(item('text-style:a/b/c', Kind.TextStyle, { uses, parts: { size: 'xl', weight: 'bold', leading: '' } }), { size: '20px' })).toEqual([uses[0]]);
  });
});

describe('editOf', () => {
  it('edits a plain value', () => {
    expect(editOf(item('colour:#fff', Kind.Colour), { value: '#000' })).toEqual({ id: 'colour:#fff', value: '#000' });
  });

  it('edits only the text style parts that were typed over', () => {
    const style = item('text-style:xl/bold/7', Kind.TextStyle, { parts: { size: 'xl', weight: 'bold', leading: '7' } });

    expect(editOf(style, { parts: { size: '24px', weight: 'bold', leading: '' } })).toEqual({ id: style.id, parts: { size: '24px' } });
  });
});

describe('tokenEditOf', () => {
  const token = item('colour:--color-brand', Kind.Colour, { token: '--color-brand' });

  it('names the token, the new value and the theme it is for', () => {
    expect(tokenEditOf(token, 'Dark', { value: '#111111' })).toEqual({ id: 'colour:--color-brand', value: '#111111', mode: 'Dark' });
  });

  it('carries the font family to load with it', () => {
    expect(tokenEditOf(token, 'Light', { value: "'Geist', sans-serif", loads: 'Geist' })).toEqual({ id: 'colour:--color-brand', value: "'Geist', sans-serif", mode: 'Light', loads: 'Geist' });
  });
});

describe('usage list', () => {
  const uses = Array.from({ length: 12 }, (_, i) => ({ file: 'src/a.css', line: i + 1, col: 1, text: 'x', part: '' }));

  it('shows the first few usages until asked for the rest', () => {
    expect(usesShown(uses, false)).toHaveLength(USES_SHOWN);
    expect(usesShown(uses, true)).toHaveLength(12);
    expect(usesShown(uses.slice(0, 3), false)).toHaveLength(3);
  });

  it('counts what the button reveals', () => {
    expect([seeMoreLabel(12), seeMoreLabel(USES_SHOWN + 1)]).toEqual(['See 7 more', 'See 1 more']);
  });

  it('splits a place into the folder and file name, which may be cut, and the position, which stays', () => {
    expect(placeParts({ file: 'src/lib/components/Card.svelte', line: 3, col: 9, text: '', part: '' })).toEqual({ dir: 'src/lib/components/', name: 'Card.svelte', position: ':3:9' });
    expect(placeParts({ file: 'app.css', line: 1, col: 2, text: '', part: '' })).toEqual({ dir: '', name: 'app.css', position: ':1:2' });
  });
});

describe('page sizes', () => {
  it('give grid sections whole rows of the columns on screen', () => {
    expect(pageSizeOf(Section.Colours, 10)).toBe(20);
    expect(pageSizeOf(Section.RawColours, 6)).toBe(12);
    expect(pageSizeOf(Section.Radii, 4)).toBe(8);
  });

  it('give list sections a fixed number of items whatever the columns', () => {
    expect(pageSizeOf(Section.Fonts, 10)).toBe(6);
    expect(pageSizeOf(Section.TextStyles, 3)).toBe(8);
  });

  it('cover every titled group', () => {
    const groups = groupsOf([item('colour:#fff', Kind.Colour), item('--ink', Kind.Colour, { token: '--ink' }), item('other:--x', Kind.Other, { token: '--x' })]);

    expect(groups.every((g) => pageSizeOf(g.title, 5) > 0)).toBe(true);
  });
});
