import { describe, expect, it, vi } from 'vitest';
import { HostClient, type HostLink, type Wire } from '../../../../packages/host-client/src';
import { createBot } from './bot';
import type { BotApi } from './bot-api';
import { HostOffline, type HostOpener } from './host-session';
import type { Link, Links } from './links';
import { issueLinkToken } from './link-token';
import { memoryTokens } from './memory-tokens';
import { callbackData, Intent, type Update } from './router';
import { Text } from './texts';

const NOW = new Date('2026-12-20T10:00:00Z');
const LINK: Link = { orgId: 'org', userId: 'ada', telegramUserId: 9, chatId: 5, state: {} };
const APPROVAL = { id: 'c1:2', chat: 'c1', permission: '2', agent: 'claude', project: 'site', line: 'run a command', allowId: 'allow', denyId: 'reject', expiresAt: Date.parse('2026-12-20T10:30:00Z') };
const PROPOSAL = { id: 'prop-1', agent: 'claude', project: 'site', route: '/', line: 'Tighten the hero', state: 'ready' };

function setup({ linked = true, offline = false, oldHost = false }: { linked?: boolean; offline?: boolean; oldHost?: boolean } = {}) {
  const sent: Wire[] = [];
  const link: HostLink = {
    send: (message) => {
      sent.push(message);
      if (message.kind === 'approvals-list' && !oldHost) {
        queueMicrotask(() => listeners.forEach((listen) => listen({ kind: 'approvals', approvals: [APPROVAL] })));
      }
      if (message.kind === 'proposals-list') {
        queueMicrotask(() => listeners.forEach((listen) => listen({ kind: 'proposals', proposals: [PROPOSAL] })));
      }
    },
    listen: (handle) => (listeners.add(handle), () => listeners.delete(handle)),
    closed: () => () => undefined,
    close: () => undefined
  };
  const listeners = new Set<(message: Wire) => void>();
  const api: BotApi = { send: vi.fn().mockResolvedValue(1), edit: vi.fn().mockResolvedValue(undefined), answer: vi.fn().mockResolvedValue(undefined) };
  const saved: Link[] = [];
  const links: Links = {
    find: async () => (linked ? { ...LINK, state: {} } : null),
    save: async (row) => void saved.push(row),
    patch: async () => undefined,
    remove: async () => undefined,
    all: async () => []
  };
  const hosts: HostOpener = { open: async () => (offline ? Promise.reject(new HostOffline()) : { client: new HostClient(link, oldHost ? 5 : undefined), hostId: 'h1' }) };
  const tokens = memoryTokens();
  const bot = createBot({ api, links, tokens, hosts, now: () => NOW });

  return { bot, api, sent, saved, tokens };
}

const press = (data: string): Update => ({ update_id: 1, callback_query: { id: 'cb', from: { id: 9 }, data, message: { message_id: 7, chat: { id: 5 } } } });
const text = (body: string): Update => ({ update_id: 1, message: { chat: { id: 5 }, from: { id: 9 }, text: body } });

describe('bot', () => {
  it('apply accepts the proposal and shows the outcome on the message', async () => {
    const { bot, api, sent } = setup();

    await bot(press(callbackData(Intent.Apply, PROPOSAL.id)));

    expect(sent).toContainEqual({ kind: 'proposal-accept', id: 'prop-1' });
    expect(api.answer).toHaveBeenCalledWith('cb', Text.Applied);
    expect(api.edit).toHaveBeenCalledWith(5, 7, expect.stringContaining(Text.Applied));
  });

  it('skip discards the proposal', async () => {
    const { bot, sent } = setup();

    await bot(press(callbackData(Intent.Skip, PROPOSAL.id)));

    expect(sent).toContainEqual({ kind: 'proposal-discard', id: 'prop-1' });
  });

  it('lists waiting approvals with allow and deny buttons', async () => {
    const { bot, api } = setup();

    await bot(text('/approvals'));

    expect(api.send).toHaveBeenCalledWith(5, expect.stringContaining('claude'), [[{ text: 'allow', data: callbackData(Intent.Allow, APPROVAL.id) }, { text: 'deny', data: callbackData(Intent.Deny, APPROVAL.id) }]]);
  });

  it('allow answers the agent with its allowing option', async () => {
    const { bot, api, sent } = setup();

    await bot(press(callbackData(Intent.Allow, APPROVAL.id)));

    expect(sent).toContainEqual({ kind: 'ai-answer', id: '2', optionId: 'allow', chat: 'c1' });
    expect(api.answer).toHaveBeenCalledWith('cb', Text.Allowed);
  });

  it('deny answers the agent with its rejecting option', async () => {
    const { bot, sent } = setup();

    await bot(press(callbackData(Intent.Deny, APPROVAL.id)));

    expect(sent).toContainEqual({ kind: 'ai-answer', id: '2', optionId: 'reject', chat: 'c1' });
  });

  it('a button for an approval that expired or was answered decides nothing', async () => {
    const { bot, api, sent } = setup();

    await bot(press(callbackData(Intent.Allow, 'c9:9')));

    expect(sent.some((message) => message.kind === 'ai-answer')).toBe(false);
    expect(api.answer).toHaveBeenCalledWith('cb', Text.Handled);
  });

  it('a button for a proposal that is gone decides nothing', async () => {
    const { bot, api, sent } = setup();

    await bot(press(callbackData(Intent.Apply, 'other')));

    expect(sent.map((message) => message.kind)).toEqual(['proposals-list']);
    expect(api.answer).toHaveBeenCalledWith('cb', Text.Handled);
  });

  it('tells a user whose computer is off to start a host', async () => {
    const { bot, api } = setup({ offline: true });

    await bot(text('/projects'));

    expect(api.send).toHaveBeenCalledWith(5, Text.Offline, undefined);
  });

  it('asks an unlinked Telegram to connect first', async () => {
    const { bot, api } = setup({ linked: false });

    await bot(text('hello'));

    expect(api.send).toHaveBeenCalledWith(5, Text.NotLinked, undefined);
  });

  it('links on /start with a valid token, once', async () => {
    const { bot, api, saved, tokens } = setup({ linked: false });
    const token = await issueLinkToken(tokens, { orgId: 'org', userId: 'ada' }, NOW);

    await bot(text(`/start ${token}`));
    await bot(text(`/start ${token}`));

    expect(saved).toEqual([{ orgId: 'org', userId: 'ada', telegramUserId: 9, chatId: 5, state: {} }]);
    expect(api.send).toHaveBeenLastCalledWith(5, Text.BadToken, undefined);
  });

  it('answers a bare /start from a linked chat with already connected and the help', async () => {
    const { bot, api } = setup();

    await bot(text('/start'));

    expect(api.send).toHaveBeenCalledWith(5, `${Text.AlreadyLinked}\n\n${Text.Help}`, undefined);
  });

  it('still says expired for a bare /start from an unlinked chat', async () => {
    const { bot, api } = setup({ linked: false });

    await bot(text('/start'));

    expect(api.send).toHaveBeenCalledWith(5, Text.BadToken, undefined);
  });

  it('tells the user to update their computer when it does not understand /approvals', async () => {
    const { bot, api } = setup({ oldHost: true });

    await bot(text('/approvals'));

    expect(api.send).toHaveBeenCalledWith(5, Text.OldHost, undefined);
  });
});
