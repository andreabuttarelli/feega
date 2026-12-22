import { describe, expect, it } from 'vitest';
import { phoneMayHear, phoneMaySay, phoneSays } from './phone-standing';

const DECIDING = ['proposal-accept', 'proposal-discard', 'agent-run-approve', 'agent-run-reject', 'proposal-pictures'];

describe('what a phone may name when it decides on a proposal or a run', () => {
  it.each(DECIDING)('lets the phone say %s with an id', (kind) => {
    expect(phoneSays({ kind, id: 'p-1_a.b:c' })).toEqual({ kind, id: 'p-1_a.b:c' });
  });

  it.each(DECIDING)('keeps only the id of %s, never a path or an address', (kind) => {
    expect(phoneSays({ kind, id: 'p1', url: 'http://localhost:9/x', path: '/etc/passwd', variant: 'v' })).toEqual({ kind, id: 'p1' });
  });

  it.each(DECIDING)('refuses %s when the id is a path or an address', (kind) => {
    expect(phoneSays({ kind, id: '../secret/.env' })).toBeNull();
    expect(phoneSays({ kind, id: 'http://localhost:9/x' })).toBeNull();
    expect(phoneSays({ kind, id: 'a/b' })).toBeNull();
    expect(phoneSays({ kind, id: '' })).toBeNull();
    expect(phoneSays({ kind, id: 'x'.repeat(201) })).toBeNull();
    expect(phoneSays({ kind, id: 7 })).toBeNull();
  });

  it('does not let the phone switch the computer to a run', () => {
    expect(phoneMaySay('agent-run-enter')).toBe(false);
    expect(phoneMaySay('agent-run-leave')).toBe(false);
  });

  it('lets the phone hear a picture of a proposal, the proposals and the runs', () => {
    expect(phoneMayHear('proposal-picture')).toBe(true);
    expect(phoneMayHear('proposals')).toBe(true);
    expect(phoneMayHear('agent-runs')).toBe(true);
  });
});
