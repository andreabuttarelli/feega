import { describe, expect, it } from 'vitest';
import { storedGate } from './stored-gate';

const rig = (root = '/app') => {
  let kept: Record<string, true> | undefined;

  return { gate: storedGate({ read: () => kept, write: (value) => void (kept = value), root: () => root }), kept: () => kept };
};

describe('storedGate', () => {
  it('is off until the user turns a view on, and only that view', () => {
    const { gate } = rig();

    expect(gate.enabled('rev')).toBe(false);
    gate.enable('rev');
    expect(gate.enabled('rev')).toBe(true);
    expect(gate.enabled('other')).toBe(false);
  });

  it('keeps the same view name of another project apart', () => {
    let kept: Record<string, true> | undefined;
    const store = { read: () => kept, write: (value: Record<string, true>) => void (kept = value) };
    storedGate({ ...store, root: () => '/one' }).enable('rev');

    expect(storedGate({ ...store, root: () => '/two' }).enabled('rev')).toBe(false);
    expect(storedGate({ ...store, root: () => '/one' }).enabled('rev')).toBe(true);
  });

  it('keeps what was on already when another view is turned on', () => {
    const { gate } = rig();
    gate.enable('a');
    gate.enable('b');

    expect([gate.enabled('a'), gate.enabled('b')]).toEqual([true, true]);
  });
});
