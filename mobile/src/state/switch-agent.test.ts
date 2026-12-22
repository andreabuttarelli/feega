import { describe, expect, it } from 'vitest';
import { AgentState, type Provider, type TeamAgent } from '../transport/types';
import { confirmLine, switchChoices } from './switch-agent';

const team = (slug: string, provider = 'claude', state?: AgentState): TeamAgent => ({ slug, name: slug, role: 'r', provider, state });
const provider = (id: string, installed = true): Provider => ({ id, label: id, installed, install: '' });

const PROVIDERS = [provider('claude'), provider('codex'), provider('grok', false)];

describe('the agents a chat can switch to', () => {
  it('leaves out the agent the chat already has', () => {
    const own = switchChoices([team('designer')], PROVIDERS, { provider: 'claude', slug: 'designer' });

    expect(own.map((choice) => choice.id)).toEqual(['provider:claude', 'provider:codex']);
  });

  it('offers the plain provider back from a team agent, and the team agent from the plain one', () => {
    expect(switchChoices([team('designer')], PROVIDERS, { provider: 'claude', slug: null }).map((choice) => choice.id)).toEqual(['team:designer', 'provider:codex']);
  });

  it('offers only what is installed and turned on', () => {
    const choices = switchChoices([team('off-one', 'claude', AgentState.Off), team('hidden-one', 'claude', AgentState.Hidden)], PROVIDERS, { provider: 'codex', slug: null });

    expect(choices.map((choice) => choice.id)).toEqual(['team:hidden-one', 'provider:claude']);
  });
});

describe('the words before switching', () => {
  it('says the new agent reads the conversation so far', () => {
    expect(confirmLine('Designer')).toBe('Designer takes over this chat and reads what was said so far.');
  });
});
