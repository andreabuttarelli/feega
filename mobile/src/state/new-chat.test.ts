import { describe, expect, it } from 'vitest';
import { AgentState } from '../transport/types';
import { SEARCH_FROM_CHOICES, choicesOf, leadOf, modelLine, remembered, searchable, suggested } from './new-chat';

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

  it('lists providers in the desktop order, Claude first', () => {
    const choices = choicesOf([], [provider('gemini'), provider('codex'), provider('claude')], '');

    expect(choices.map((choice) => choice.id)).toEqual(['provider:claude', 'provider:codex', 'provider:gemini']);
  });
});

describe('who is suggested first', () => {
  const choices = () => choicesOf([team('designer'), team('dev')], [provider('claude'), provider('gemini')], '');
  const chat = (slug: string | undefined, agent: string, updatedAt: number) => ({ slug, agent, updatedAt });

  it('is the agent used last', () => {
    expect(suggested(choices(), [chat(undefined, 'gemini', 1), chat('dev', 'claude', 2)])?.id).toBe('team:dev');
  });

  it('is the team lead when nothing was used', () => {
    expect(suggested(choices(), [])?.id).toBe('team:designer');
  });

  it('skips a last used agent that cannot start any more', () => {
    expect(suggested(choices(), [chat('gone', 'claude', 5)])?.id).toBe('team:designer');
  });

  it('is the first provider when there is no team', () => {
    expect(suggested(choicesOf([], [provider('gemini'), provider('claude')], ''), [])?.id).toBe('provider:claude');
  });
});

describe('who answers before anything is chosen', () => {
  const chats = [{ slug: 'designer', agent: 'codex', updatedAt: 2 }, { slug: null, agent: 'claude', updatedAt: 1 }];

  it('is the designer of the project', () => {
    expect(leadOf([team('dev'), team('designer')], [provider('claude')], [], 'shop')?.id).toBe('team:designer');
  });

  it('is the provider used last, with no role, when there is no project', () => {
    expect(leadOf([team('designer')], [provider('claude'), provider('codex')], chats, undefined)?.target).toEqual({ provider: 'codex' });
  });
});

describe('the line that says who answers', () => {
  it('names the provider and the model it will start with', () => {
    expect(modelLine('claude', [{ ...provider('claude'), label: 'Claude Code', model: 'Opus 5.6' }], {})).toBe('Claude Code · Opus 5.6');
  });

  it('uses the last model seen when the computer does not say it', () => {
    expect(modelLine('feega', [], { feega: 'Sonnet 5.6' })).toBe('Feega Cloud · Sonnet 5.6');
  });

  it('names only the provider when the model is not known', () => {
    expect(modelLine('codex', [{ ...provider('codex'), label: 'Codex' }], {})).toBe('Codex');
  });
});
