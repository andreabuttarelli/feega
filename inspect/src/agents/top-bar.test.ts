import { describe, expect, it } from 'vitest';
import { ShowAction, ShowKind } from './show-steps';
import { BarOp, MAX_BAR_ITEMS, barChanged, barOf, type BarItem } from './top-bar';

const ICONS = ['chart', 'rocket'];
const flows = { id: 'flows', icon: 'rocket', label: 'Flows', steps: [{ action: ShowAction.Open, kind: ShowKind.Flow }] };
const docs = { id: 'docs', label: 'Docs', link: 'https://example.com/docs' };
const changed = (items: BarItem[], change: unknown) => barChanged(items, change, ICONS);
const problemOf = (item: unknown) => (changed([], { op: BarOp.Put, item }) as { problem: string }).problem;

describe('the added items of the top bar', () => {
  it('adds, changes in place, reorders and removes', () => {
    const both = barOf([flows, docs], ICONS);
    const renamed = changed(both, { op: BarOp.Put, item: { ...flows, label: 'Map' } });
    const moved = changed(both, { op: BarOp.Move, id: 'docs', before: 'flows' });

    expect(renamed).toEqual({ items: [{ ...flows, label: 'Map' }, docs] });
    expect(moved).toEqual({ items: [docs, flows] });
    expect(changed(both, { op: BarOp.Remove, id: 'flows' })).toEqual({ items: [docs] });
  });

  it('keeps a menu with rows, separators and checks', () => {
    const menu = [{ label: 'Phone', checked: true, steps: [{ action: ShowAction.Device, value: 'phone' }] }, { separator: true }, { label: 'Tidy up', ask: 'Tidy up this page' }];

    expect(changed([], { op: BarOp.Put, item: { id: 'more', icon: 'chart', title: 'More', menu } })).toEqual({ items: [{ id: 'more', icon: 'chart', title: 'More', menu }] });
  });

  it('refuses anything outside the closed list, and says why', () => {
    expect(problemOf({ ...docs, link: 'javascript:alert(1)' })).toContain('https');
    expect(problemOf({ ...docs, link: 'http://example.com' })).toContain('https');
    expect(problemOf({ id: 'run', label: 'Run', command: 'rm' })).toContain('command must be one of');
    expect(problemOf({ ...flows, steps: [{ action: 'eval' }] })).toContain('steps takes');
    expect(problemOf({ ...docs, ask: 'and this' })).toContain('exactly one');
    expect(problemOf({ ...flows, icon: 'skull' })).toBe('no icon skull, use one of: chart, rocket');
    expect(problemOf({ id: 'bare', icon: 'chart', ask: 'x' })).toContain('needs a title');
  });

  it('never touches share, publish or full screen', () => {
    expect(problemOf({ ...docs, id: 'publish' })).toContain('cannot be changed');
    expect(changed([], { op: BarOp.Remove, id: 'share' })).toEqual({ problem: 'share is part of the bar and cannot be changed' });
  });

  it('opens a saved bar without the items it cannot read', () => {
    expect(barOf([flows, { id: 'old', shell: 'ls' }, docs], ICONS)).toEqual([flows, docs]);
    expect(barOf('nothing', ICONS)).toEqual([]);
  });

  it('stops at the limit', () => {
    const full = barOf(Array.from({ length: MAX_BAR_ITEMS }, (_, at) => ({ ...docs, id: `docs-${at}` })), ICONS);

    expect(changed(full, { op: BarOp.Put, item: docs })).toEqual({ problem: `the bar takes ${MAX_BAR_ITEMS} items at most` });
  });
});
