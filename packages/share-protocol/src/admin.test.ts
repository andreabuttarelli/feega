import { describe, expect, it } from 'vitest';
import { AdminOp, commandOf } from './admin';

describe('commandOf', () => {
  it('reads the four commands', () => {
    expect(commandOf({ op: 'kick', userId: 'bo' })).toEqual({ op: AdminOp.Kick, userId: 'bo' });
    expect(commandOf({ op: 'restore', userId: 'bo' })).toEqual({ op: AdminOp.Restore, userId: 'bo' });
    expect(commandOf({ op: 'role', userId: 'bo', role: 'viewer' })).toEqual({ op: AdminOp.Role, userId: 'bo', role: 'viewer' });
    expect(commandOf({ op: 'revoke' })).toEqual({ op: AdminOp.Revoke });
  });

  it('drops what is not a command, and never lets a role go beyond editor', () => {
    for (const bad of [null, 'kick', {}, { op: 'sudo' }, { op: 'kick' }, { op: 'kick', userId: '' }, { op: 'role', userId: 'bo' }, { op: 'role', userId: 'bo', role: 'owner' }, { op: 'role', userId: 'bo', role: 'client' }]) {
      expect(commandOf(bad)).toBeNull();
    }
  });
});
