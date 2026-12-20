import { describe, expect, it } from 'vitest';
import { HostClient, type HostLink, type Wire } from './client';

function fakeLink(answer: (sent: Wire) => Wire[] = () => []) {
  const sent: Wire[] = [];
  const listeners = new Set<(message: Wire) => void>();
  const emit = (message: Wire) => listeners.forEach((listen) => listen(message));
  const link: HostLink = {
    send: (message) => {
      sent.push(message);
      queueMicrotask(() => answer(message).forEach(emit));
    },
    listen: (handle) => (listeners.add(handle), () => listeners.delete(handle)),
    closed: () => () => undefined,
    close: () => undefined
  };

  return { link, sent, emit };
}

describe('HostClient', () => {
  it('lists chats through ai-list', async () => {
    const { link, sent } = fakeLink(() => [{ kind: 'ai-chats', chats: [{ id: 'c1', agent: 'claude', slug: 'site', title: 'Hero', updatedAt: 3, running: true }] }]);

    const chats = await new HostClient(link).chats();

    expect(sent).toEqual([{ kind: 'ai-list' }]);
    expect(chats).toEqual([{ id: 'c1', agent: 'claude', project: 'site', title: 'Hero', updatedAt: 3, running: true }]);
  });

  it('lists the proposals still waiting for a decision', async () => {
    const rows = [
      { id: 'p1', agent: 'claude', project: 'site', route: '/', line: 'Tighten the hero', state: 'ready' },
      { id: 'p2', agent: 'claude', project: 'site', route: '/', line: 'Old', state: 'accepted' }
    ];
    const { link } = fakeLink(() => [{ kind: 'proposals', proposals: rows }]);

    expect(await new HostClient(link).proposals()).toEqual([{ id: 'p1', agent: 'claude', project: 'site', route: '/', line: 'Tighten the hero' }]);
  });

  it('maps accept and discard to the proposal messages', async () => {
    const { link, sent } = fakeLink();
    const client = new HostClient(link);

    await client.accept('p1');
    await client.discard('p2');

    expect(sent).toEqual([{ kind: 'proposal-accept', id: 'p1' }, { kind: 'proposal-discard', id: 'p2' }]);
  });

  it('lists the approvals waiting for an answer', async () => {
    const rows = [{ id: 'c1:2', chat: 'c1', permission: '2', agent: 'claude', project: 'site', line: 'run a command', reason: 'Asking because this run read a web page.', allowId: 'allow', denyId: 'reject', expiresAt: 5000 }];
    const { link, sent } = fakeLink(() => [{ kind: 'approvals', approvals: rows }]);

    const cards = await new HostClient(link).approvals();

    expect(sent).toEqual([{ kind: 'approvals-list' }]);
    expect(cards).toEqual([{ id: 'c1:2', chat: 'c1', permission: '2', agent: 'claude', project: 'site', line: 'run a command', reason: 'Asking because this run read a web page.', allowId: 'allow', denyId: 'reject', expiresAt: 5000 }]);
  });

  it('answers an approval through ai-answer with the option the agent offered', async () => {
    const { link, sent } = fakeLink();
    const client = new HostClient(link);
    const card = { id: 'c1:2', chat: 'c1', permission: '2', agent: 'claude', project: 'site', line: 'run a command', allowId: 'allow', denyId: 'reject', expiresAt: 5000 };

    await client.allow(card);
    await client.deny(card);

    expect(sent).toEqual([{ kind: 'ai-answer', id: '2', optionId: 'allow', chat: 'c1' }, { kind: 'ai-answer', id: '2', optionId: 'reject', chat: 'c1' }]);
  });

  it('sends into an existing chat, or starts one with an agent', async () => {
    const { link, sent } = fakeLink();
    const client = new HostClient(link);

    await client.say({ text: 'hi', chat: 'c1' });
    await client.say({ text: 'yo', agent: 'claude', project: 'site' });

    expect(sent[0]).toMatchObject({ kind: 'ai-send', text: 'hi', chat: 'c1' });
    expect(sent[1]).toMatchObject({ kind: 'ai-send', text: 'yo', run: 'claude', slug: 'site' });
  });

  it('turns ai-event frames into chat events', () => {
    const { link, emit } = fakeLink();
    const seen: unknown[] = [];

    new HostClient(link).watch((event) => seen.push(event));
    emit({ kind: 'ai-event', chat: 'c1', event: { kind: 'text', text: 'Hel' } });
    emit({ kind: 'ai-event', chat: 'c1', event: { kind: 'done', reason: 'end' } });
    emit({ kind: 'ai-event', chat: 'c1', event: { kind: 'thought', text: 'hmm' } });

    expect(seen).toEqual([{ chat: 'c1', kind: 'text', text: 'Hel' }, { chat: 'c1', kind: 'done' }]);
  });

  it('fails a pending question when the link drops', async () => {
    const dropped: Array<() => void> = [];
    const link: HostLink = { send: () => undefined, listen: () => () => undefined, closed: (handle) => (dropped.push(handle), () => undefined), close: () => undefined };
    const asking = new HostClient(link).chats();

    dropped.forEach((handle) => handle());

    await expect(asking).rejects.toThrow();
  });
});
