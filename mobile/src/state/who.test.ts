import { describe, expect, it } from 'vitest';
import type { Roster } from '../transport/types';
import { whoOf } from './who';

const roster: Roster = { team: [{ slug: 'designer', name: 'Designer', role: 'lead', provider: 'claude' }], providers: [] };

describe('whoOf', () => {
  it('names a team agent by its own name', () => {
    expect(whoOf({ agent: 'claude', slug: 'designer' }, roster)).toEqual({ name: 'Designer', seed: 'designer' });
  });

  it('falls back to the provider for a chat without a team agent', () => {
    expect(whoOf({ agent: 'claude', slug: null }, roster)).toEqual({ name: 'claude', seed: 'claude' });
  });
});
