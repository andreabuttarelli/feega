import { describe, expect, it } from 'vitest';
import { Kind } from '@feega/live-edit/design-system';
import type { DesignItem } from '../messages';
import { affectedOf, editOf, groupsOf, placeOf, placesLabel } from './design-groups';

const item = (id: string, kind: Kind, extra: Partial<DesignItem> = {}): DesignItem => ({ id, kind, value: id.split(':')[1], count: 1, uses: [], ...extra });

describe('groupsOf', () => {
  it('groups by kind in the panel order and skips empty kinds', () => {
    const groups = groupsOf([item('radius:8px', Kind.Radius), item('colour:#fff', Kind.Colour), item('colour:#000', Kind.Colour)]);

    expect(groups.map((g) => [g.title, g.items.length])).toEqual([['Colours', 2], ['Radii', 1]]);
  });

  it('keeps the order of the items inside a group', () => {
    expect(groupsOf([item('colour:#b', Kind.Colour), item('colour:#a', Kind.Colour)])[0].items.map((i) => i.id)).toEqual(['colour:#b', 'colour:#a']);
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
