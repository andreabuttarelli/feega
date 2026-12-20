import { describe, expect, it } from 'vitest';
import { memoryFnGate, storedFnGate, type FnEntries } from './fn-gate';

describe('the functions gate', () => {
  it('approves one version of the file for one view', () => {
    const gate = memoryFnGate();

    expect(gate.approved('rev', 'v1')).toBe(false);
    gate.approve('rev', 'v1');
    expect(gate.approved('rev', 'v1')).toBe(true);
    expect(gate.approved('other', 'v1')).toBe(false);
  });

  it('revokes the approval, the writes and every do-not-ask-again when the file hash changes', () => {
    const gate = memoryFnGate();
    gate.approve('rev', 'v1');
    gate.enableWrites('rev', 'v1');
    gate.mute('rev', 'v1', 'update');

    expect([gate.approved('rev', 'v2'), gate.writes('rev', 'v2'), gate.muted('rev', 'v2', 'update')]).toEqual([false, false, false]);
    gate.approve('rev', 'v2');
    expect([gate.approved('rev', 'v2'), gate.writes('rev', 'v2'), gate.muted('rev', 'v2', 'update')]).toEqual([true, false, false]);
    expect(gate.approved('rev', 'v1')).toBe(false);
  });

  it('does not turn writes on or mute a function for a file nobody approved', () => {
    const gate = memoryFnGate();
    gate.enableWrites('rev', 'v1');
    gate.mute('rev', 'v1', 'update');

    expect([gate.approved('rev', 'v1'), gate.writes('rev', 'v1'), gate.muted('rev', 'v1', 'update')]).toEqual([false, false, false]);
  });

  it('mutes one function, not the others', () => {
    const gate = memoryFnGate();
    gate.approve('rev', 'v1');
    gate.mute('rev', 'v1', 'update');

    expect([gate.muted('rev', 'v1', 'update'), gate.muted('rev', 'v1', 'remove')]).toEqual([true, false]);
  });

  it('keeps the same view of another project apart and survives a restart', () => {
    let kept: FnEntries | undefined;
    const store = { read: () => kept, write: (value: FnEntries) => void (kept = value) };
    storedFnGate({ ...store, root: () => '/one' }).approve('rev', 'v1');

    expect(storedFnGate({ ...store, root: () => '/two' }).approved('rev', 'v1')).toBe(false);
    expect(storedFnGate({ ...store, root: () => '/one' }).approved('rev', 'v1')).toBe(true);
  });
});
