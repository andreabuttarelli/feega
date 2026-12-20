import { describe, expect, it, vi } from 'vitest';
import { HostClient, type HostLink, type Wire } from '../../../../packages/host-client/src';
import type { BotApi } from './bot-api';
import type { HostOpener } from './host-session';
import type { Link, Links } from './links';
import { notifyAll } from './notify';
import { callbackData, Intent } from './router';

const APPROVAL = { id: 'c1:2', chat: 'c1', permission: '2', agent: 'claude', project: 'site', line: 'send an email', reason: 'Asking because this run read a web page.', allowId: 'allow', denyId: 'reject', expiresAt: Date.parse('2026-12-20T10:30:00Z') };

function setup(state: Link['state'] = {}) {
  const listeners = new Set<(message: Wire) => void>();
  const answers: Record<string, Wire> = {
    'ai-list': { kind: 'ai-chats', chats: [] },
    'proposals-list': { kind: 'proposals', proposals: [] },
    'approvals-list': { kind: 'approvals', approvals: [APPROVAL] }
  };
  const link: HostLink = {
    send: (message) => queueMicrotask(() => listeners.forEach((listen) => listen(answers[message.kind]))),
    listen: (handle) => (listeners.add(handle), () => listeners.delete(handle)),
    closed: () => () => undefined,
    close: () => undefined
  };
  const row: Link = { orgId: 'org', userId: 'ada', telegramUserId: 9, chatId: 5, state };
  const patched: Link['state'][] = [];
  const links: Links = {
    find: async () => row,
    save: async () => undefined,
    patch: async (_user, next) => void patched.push(next),
    remove: async () => undefined,
    all: async () => [row]
  };
  const api: BotApi = { send: vi.fn().mockResolvedValue(1), edit: vi.fn().mockResolvedValue(undefined), answer: vi.fn().mockResolvedValue(undefined) };
  const hosts: HostOpener = { open: async () => ({ client: new HostClient(link), hostId: 'h1' }) };

  return { deps: { api, links, hosts }, api, patched };
}

describe('notify', () => {
  it('pushes a waiting approval with allow and deny buttons, why included', async () => {
    const { deps, api } = setup({ proposals: [] });

    await notifyAll(deps);

    expect(api.send).toHaveBeenCalledWith(5, expect.stringContaining('Asking because this run read a web page.'), [[{ text: 'allow', data: callbackData(Intent.Allow, APPROVAL.id) }, { text: 'deny', data: callbackData(Intent.Deny, APPROVAL.id) }]]);
  });

  it('does not push an approval it already pushed', async () => {
    const { deps, api } = setup({ proposals: [], approvals: [APPROVAL.id] });

    await notifyAll(deps);

    expect(api.send).not.toHaveBeenCalled();
  });

  it('remembers the approvals it pushed', async () => {
    const { deps, patched } = setup({ proposals: [] });

    await notifyAll(deps);

    expect(patched.at(-1)?.approvals).toEqual([APPROVAL.id]);
  });
});
