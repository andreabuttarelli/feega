import { describe, expect, it } from 'vitest';
import { emptyFlowLayout, type FlowLayout } from '../host/flow-layout-file';
import { flowsState } from './flows-state.svelte';

const layoutWith = (boxes: FlowLayout['boxes'], extra: Partial<FlowLayout> = {}): FlowLayout => ({ ...emptyFlowLayout(), boxes, ...extra });

const box = (x: number) => ({ x, y: 0, w: 300, h: 200 });

function setup() {
  const saved = { layouts: [] as FlowLayout[] };
  const flows = flowsState({
    shot: async () => null,
    convert: async (png) => png,
    usable: async () => true,
    record: () => undefined,
    save: () => undefined,
    saveLayout: (layout) => void saved.layouts.push(layout),
    driver: () => ({}) as never,
    pageDriver: () => ({}) as never,
    signIn: async () => true
  });

  return { flows, saved };
}

describe('flows keep what the person arranged', () => {
  it('a read from before a drag does not put the old position back', () => {
    const { flows } = setup();
    flows.show([], layoutWith({ a: box(0), b: box(0) }));

    flows.setLayout(layoutWith({ a: box(500), b: box(0) }));
    flows.show([], layoutWith({ a: box(0), b: box(0) }));

    expect(flows.state.layout.boxes.a.x).toBe(500);
  });

  it('a change made elsewhere to another flow arrives', () => {
    const { flows } = setup();
    flows.show([], layoutWith({ a: box(0), b: box(0) }));

    flows.setLayout(layoutWith({ a: box(500), b: box(0) }));
    flows.show([], layoutWith({ a: box(0), b: box(900) }));

    expect(flows.state.layout.boxes.a.x).toBe(500);
    expect(flows.state.layout.boxes.b.x).toBe(900);
  });

  it('a flow hidden by the person stays hidden after a read of the old file', () => {
    const { flows } = setup();
    flows.show([], layoutWith({}, { hidden: [] }));

    flows.setLayout(layoutWith({}, { hidden: ['a'] }));
    flows.show([], layoutWith({}, { hidden: [] }));

    expect(flows.state.layout.hidden).toEqual(['a']);
  });

  it('the read that lands after the drag keeps it', () => {
    const { flows } = setup();
    flows.show([], layoutWith({ a: box(0) }));

    flows.setLayout(layoutWith({ a: box(500) }));
    flows.show([], layoutWith({ a: box(500) }));
    flows.show([], layoutWith({ a: box(500) }));

    expect(flows.state.layout.boxes.a.x).toBe(500);
  });
});
