import { describe, expect, it } from 'vitest';
import { blankComponent, setVariantProps, withArea } from '../../../packages/boards/src/component';
import { cellsFrom, hasSuggestions, propsFromJson, liveMessageOf, missingNote, persistedSides, pushedBelow, revOf, rowRevOf, suggestableOf, variantAt } from './board-component';

const HUG = { w: false, h: false };

const cells = [
  { index: 0, label: 'Primary', x: 16, y: 16, width: 100, height: 60 },
  { index: 1, label: 'Ghost', x: 164, y: 16, width: 100, height: 60 }
];

describe('which variant a point on the item is in', () => {
  it('finds the variant under the point, name included', () => {
    expect(variantAt(cells, { x: 20, y: 70 })).toBe(0);
    expect(variantAt(cells, { x: 200, y: 20 })).toBe(1);
  });

  it('takes the point between two variants as the nearest one on the left', () => {
    expect(variantAt(cells, { x: 140, y: 30 })).toBe(0);
  });

  it('has no variant for a point above and left of all of them', () => {
    expect(variantAt(cells, { x: 2, y: 2 })).toBeNull();
    expect(variantAt([], { x: 20, y: 20 })).toBeNull();
  });
});

describe('what the editor tells a mounted row', () => {
  it('sends the variants under the label the runtime reads, and the width', () => {
    const spec = setVariantProps({ ...blankComponent('a.tsx', 'A'), width: 300 }, 0, { tone: 'x' });

    expect(liveMessageOf(spec, HUG)).toEqual({ type: 'feega:mount:props', variants: [{ label: 'Default', props: { tone: 'x' } }], row: { width: 300, rev: revOf(spec), fixed: HUG } });
  });

  it('sends a width of zero when none is set', () => {
    expect(liveMessageOf(blankComponent('a.tsx', 'A'), HUG).row.width).toBe(0);
  });

  it('sends which sides of the area are fixed, and a revision that changes with them', () => {
    const spec = blankComponent('a.tsx', 'A');
    const fixed = { w: true, h: false };

    expect(liveMessageOf(spec, fixed).row.fixed).toEqual(fixed);
    expect(rowRevOf(spec, fixed)).not.toBe(rowRevOf(spec, HUG));
    expect(rowRevOf(spec, HUG)).toBe(revOf(spec));
  });

  it('takes the sides the file fixes, whatever was measured', () => {
    expect(persistedSides(withArea(blankComponent('a.tsx', 'A'), { h: 800 }))).toEqual({ w: false, h: true });
    expect(persistedSides(blankComponent('a.tsx', 'A'))).toEqual(HUG);
  });
});

describe('reading what the mounted page reports', () => {
  it('keeps well formed cells and drops the rest', () => {
    expect(cellsFrom([{ index: 0, label: 'A', x: 1, y: 2, width: 3, height: 4 }, { nope: true }, null])).toEqual([{ index: 0, label: 'A', x: 1, y: 2, width: 3, height: 4 }]);
    expect(cellsFrom(undefined)).toEqual([]);
  });

  it('hands the variant suggester the kind, options and default of each prop', () => {
    expect(suggestableOf([{ name: 'tone', kind: 'select', required: false, options: ['a', 'b'], default: 'a' }, { name: 'label', kind: 'text', required: true }])).toEqual([
      { name: 'tone', kind: 'select', options: ['a', 'b'], default: 'a' },
      { name: 'label', kind: 'text', options: undefined, default: undefined }
    ]);
    expect(suggestableOf(null)).toEqual([]);
  });
});

describe('revision of a component item', () => {
  it('changes with any variant prop or the width, and only then', () => {
    const base = blankComponent('a.tsx', 'A');

    expect(revOf(base)).toBe(revOf(blankComponent('a.tsx', 'A')));
    expect(revOf(setVariantProps(base, 0, { x: 1 }))).not.toBe(revOf(base));
    expect(revOf({ ...base, width: 200 })).not.toBe(revOf(base));
  });
});

describe('an item that grows over the ones under it', () => {
  const grown = { id: 'a', x: 0, y: 0, w: 400, h: 300 };
  const items = [grown, { id: 'b', x: 20, y: 220, w: 300, h: 100 }, { id: 'c', x: 900, y: 220, w: 100, h: 100 }, { id: 'd', x: 0, y: -400, w: 100, h: 100 }, { id: 'e', x: 0, y: 900, w: 100, h: 100 }];

  it('moves only the ones it now touches, to leave room for their name', () => {
    expect(pushedBelow(items, grown)).toEqual([{ id: 'b', x: 20, y: 372, w: 300, h: 100 }]);
  });

  it('leaves the ones far enough away where they are', () => {
    expect(pushedBelow(items, { ...grown, h: 100 })).toEqual([]);
  });
});

describe('what a component says when it cannot draw', () => {
  const controls = [
    { name: 'title', kind: 'text', required: true },
    { name: 'body', kind: 'text', required: true },
    { name: 'tone', kind: 'select', required: false }
  ];

  it('names the component and the props it is missing, in plain words', () => {
    expect(missingNote('Callout', 'Cannot read properties of undefined (reading \'title\')', controls)).toEqual({ title: 'Callout', detail: 'Needs props to draw: title, body.', hint: 'Fill them in the right bar.' });
  });

  it('says so when it rendered nothing', () => {
    expect(missingNote('Callout', 'It rendered nothing', controls).detail).toBe('Rendered nothing with these props.');
  });

  it('still names it when the props are not known', () => {
    expect(missingNote('Callout', 'boom', null)).toEqual({ title: 'Callout', detail: 'Cannot draw on its own.', hint: 'Write its props as JSON in the right bar.' });
  });
});

describe('suggested variants', () => {
  it('finds something only when a prop can vary', () => {
    expect(hasSuggestions([{ name: 'Default', props: {} }])).toBe(false);
    expect(hasSuggestions([{ name: 'tone: a', props: { tone: 'a' } }])).toBe(true);
  });
});

describe('props written by hand', () => {
  it('reads a JSON object', () => {
    expect(propsFromJson('{"item":{"title":"Tip"}}')).toEqual({ item: { title: 'Tip' } });
    expect(propsFromJson('  ')).toEqual({});
  });

  it('refuses anything that is not an object', () => {
    expect(propsFromJson('[1]')).toBeNull();
    expect(propsFromJson('{oops')).toBeNull();
  });
});
