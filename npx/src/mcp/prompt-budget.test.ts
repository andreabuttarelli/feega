import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENTS, rolePrompt } from '../../../inspect/src/agents/agent-def';
import { DELEGATE_INSTRUCTIONS, delegateTools } from './delegate-tools';
import { teamTools } from './team-tools';

const BEFORE_RULE_CHARS: Record<string, number> = { designer: 2465, developer: 2382, 'seo-geo': 2374, growth: 2585 };

const noAsk = async () => ({});

const chatText = (slug: string): number => {
  const agent = DEFAULT_AGENTS.find((each) => each.slug === slug)!;
  const delegate = delegateTools(noAsk, 'chat').feega_delegate.description;
  const message = teamTools(noAsk, 'chat').feega_message_agent.description;

  return rolePrompt(agent, DEFAULT_AGENTS).length + DELEGATE_INSTRUCTIONS.length + delegate.length + message.length;
};

describe('the text an agent carries in every chat', () => {
  it.each(Object.entries(BEFORE_RULE_CHARS))('does not grow for %s', (slug, before) => {
    expect(chatText(slug)).toBeLessThanOrEqual(before);
  });

  it('tells feega_delegate never to take a small edit', () => {
    expect(delegateTools(noAsk, 'chat').feega_delegate.description).toMatch(/never a small edit/);
    expect(DELEGATE_INSTRUCTIONS).toMatch(/never a small edit/);
  });
});
