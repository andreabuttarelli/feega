import { describe, expect, it } from 'vitest';
import type { Roster } from '../transport/types';
import { whoOf } from './who';

const roster: Roster = { team: [{ slug: 'designer', name: 'Designer', role: 'lead', provider: 'claude' }], providers: [] };

describe('whoOf', () => {
  it('never shows the old lead names from the roster', () => {
    expect(whoOf({ agent: 'claude', slug: 'designer' }, roster)).toEqual({ name: 'Agent', seed: 'designer' });
    expect(whoOf({ agent: 'claude', slug: 'designer' }, { team: [{ slug: 'designer', name: 'Feego', role: 'lead', provider: 'claude' }], providers: [] })).toEqual({ name: 'Agent', seed: 'designer' });
  });

  it('names a custom team agent by its own name', () => {
    expect(whoOf({ agent: 'claude', slug: 'developer' }, { team: [{ slug: 'developer', name: 'Developer', role: 'dev', provider: 'claude' }], providers: [] })).toEqual({ name: 'Developer', seed: 'developer' });
  });

  it('calls a chat without a team agent Agent', () => {
    expect(whoOf({ agent: 'claude', slug: null }, roster)).toEqual({ name: 'Agent', seed: 'claude' });
  });

  it('uses the name the computer sent on the row', () => {
    expect(whoOf({ agent: 'claude', slug: null, name: 'Beatrice' }, roster)).toEqual({ name: 'Beatrice', seed: 'claude' });
  });
});
