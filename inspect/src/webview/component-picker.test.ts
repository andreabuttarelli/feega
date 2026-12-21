import { describe, expect, it } from 'vitest';
import type { ComponentRow } from '../host/component-list';
import { COMPONENT_DRAG, draggedComponent, matchingRows } from './component-picker';

const row = (name: string, file: string): ComponentRow => ({ name, file, folder: '', uses: 0, examples: [] });
const rows = [row('Button', 'src/components/Button.tsx'), row('Card', 'src/components/Card.tsx'), row('PricingTable', 'src/sections/Pricing.tsx')];

describe('finding a component to put on a board', () => {
  it('lists everything for an empty search', () => {
    expect(matchingRows(rows, '  ')).toEqual(rows);
  });

  it('matches the name or the file, whatever the case', () => {
    expect(matchingRows(rows, 'butt').map((one) => one.name)).toEqual(['Button']);
    expect(matchingRows(rows, 'SECTIONS').map((one) => one.name)).toEqual(['PricingTable']);
  });

  it('puts a name that starts with the search before one that only contains it', () => {
    expect(matchingRows([row('IconButton', 'a.tsx'), row('Button', 'b.tsx')], 'button').map((one) => one.name)).toEqual(['Button', 'IconButton']);
  });
});

describe('dragging a component from the panel to a board', () => {
  it('round trips through the drag data', () => {
    const data = new Map<string, string>();
    const transfer = { setData: (type: string, value: string) => data.set(type, value), getData: (type: string) => data.get(type) ?? '' };
    transfer.setData(COMPONENT_DRAG, JSON.stringify({ file: 'src/Button.tsx', name: 'Button' }));

    expect(draggedComponent(transfer)).toEqual({ file: 'src/Button.tsx', name: 'Button' });
  });

  it('ignores anything else that is dropped', () => {
    expect(draggedComponent({ getData: () => '' })).toBeNull();
    expect(draggedComponent({ getData: () => '{"file":"../x.tsx","name":"X"}' })).toBeNull();
    expect(draggedComponent({ getData: () => 'not json' })).toBeNull();
  });
});
