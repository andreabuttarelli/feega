import { describe, expect, it } from 'vitest';
import { AgentState } from '../transport/types';
import { SEARCH_FROM_CHOICES, choicesOf, remembered, searchable } from './new-chat';

const team = (slug: string, state: AgentState = AgentState.Active, provider = 'claude') => ({ slug, name: slug.toUpperCase(), role: 'role', provider, state });
const provider = (id: string, installed = true) => ({ id, label: id, installed, install: `npm i ${id}` });

describe('who a new chat can start with', () => {
  it('lists the team faces first, then the installed providers', () => {
    const choices = choicesOf([team('designer'), team('dev')], [provider('claude'), provider('codex')], '');

    expect(choices.map((choice) => choice.id)).toEqual(['team:designer', 'team:dev', 'provider:claude', 'provider:codex']);
  });

  it('keeps hidden agents, they still start alone, and leaves out the off ones', () => {
    const choices = choicesOf([team('a', AgentState.Hidden), team('b', AgentState.Off)], [], '');

    expect(choices.map((choice) => choice.id)).toEqual(['team:a']);
  });

  it('leaves out providers that are not installed', () => {
    expect(choicesOf([], [provider('claude'), provider('gemini', false)], '').map((choice) => choice.id)).toEqual(['provider:claude']);
  });

  it('starts a team agent on its own provider', () => {
    const [choice] = choicesOf([team('designer', AgentState.Active, 'codex')], [], '');

    expect(choice.target).toEqual({ provider: 'codex', slug: 'designer' });
  });

  it('starts a provider alone', () => {
    const [choice] = choicesOf([], [provider('codex')], '');

    expect(choice.target).toEqual({ provider: 'codex' });
  });

  it('shows a search field above ten choices only', () => {
    expect(searchable(SEARCH_FROM_CHOICES)).toBe(false);
    expect(searchable(SEARCH_FROM_CHOICES + 1)).toBe(true);
  });

  it('filters by what is typed', () => {
    const choices = choicesOf([team('designer'), team('dev')], [provider('codex')], 'des');

    expect(choices.map((choice) => choice.id)).toEqual(['team:designer']);
  });

  it('remembers the last choice only while it can still start', () => {
    const choices = choicesOf([team('designer')], [provider('claude')], '');

    expect(remembered(choices, 'provider:claude')?.id).toBe('provider:claude');
    expect(remembered(choices, 'team:gone')).toBeNull();
    expect(remembered(choices, null)).toBeNull();
  });
});
