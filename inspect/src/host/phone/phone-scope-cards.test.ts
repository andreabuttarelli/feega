import { describe, expect, it } from 'vitest';
import { phoneScopeLimit, type PhoneScope } from './phone-scope';

const VISIBLE = new Set(['p1', 'run-7']);

const scope: PhoneScope = { root: '/nowhere', ownsChat: () => true, sees: async (id) => VISIBLE.has(id), names: () => false, offers: async () => true };

const refuses = async (message: Record<string, unknown>) => (await phoneScopeLimit(message, scope)) !== null;

const DECIDING = ['proposal-accept', 'proposal-discard', 'agent-run-approve', 'agent-run-reject', 'proposal-pictures'];

describe('a phone names only the proposals and runs it can see', () => {
  it.each(DECIDING)('lets %s through for a card in the deck', async (kind) => {
    expect(await refuses({ kind, id: 'p1' })).toBe(false);
    expect(await refuses({ kind, id: 'run-7' })).toBe(false);
  });

  it.each(DECIDING)('refuses %s for an id that is not in the deck', async (kind) => {
    expect(await refuses({ kind, id: 'someone-elses' })).toBe(true);
  });

  it('does not look at ids of messages that name no card', async () => {
    expect(await refuses({ kind: 'ai-list' })).toBe(false);
  });
});
