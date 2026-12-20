import { describe, expect, it } from 'vitest';
import { HostTransport, type HostLink } from './host';
import { EventKind, ItemKind, ProposalState, ToolState, Verdict, type ThreadEvent } from './types';

const fakeLink = () => {
  const sent: any[] = [];
  const handlers = new Set<(message: any) => void>();
  const closers = new Set<() => void>();
  const link: HostLink = {
    send: (message) => void sent.push(message),
    listen: (handle) => (handlers.add(handle), () => void handlers.delete(handle)),
    closed: (handle) => (closers.add(handle), () => void closers.delete(handle))
  };

  return { link, sent, hear: (message: unknown) => handlers.forEach((handle) => handle(message)), drop: () => closers.forEach((handle) => handle()) };
};

describe('a host that goes away', () => {
  it('fails a pending ask instead of hanging', async () => {
    const { link, drop } = fakeLink();
    const pending = new HostTransport(link).listThreads();
    drop();

    await expect(pending).rejects.toThrow(/closed|lost/i);
  });

  it('fails an ask made after the close', async () => {
    const { link, drop } = fakeLink();
    const transport = new HostTransport(link);
    drop();

    await expect(transport.proposals()).rejects.toThrow(/closed|lost/i);
  });

  it('tells whoever listens that the link closed', () => {
    const { link, drop } = fakeLink();
    const seen: string[] = [];
    new HostTransport(link).closed(() => seen.push('closed'));
    drop();

    expect(seen).toEqual(['closed']);
  });
});

describe('HostTransport', () => {
  it('shows the last line the host reports for a chat', async () => {
    const { link, hear } = fakeLink();
    const pending = new HostTransport(link).listThreads();
    hear({ kind: 'ai-chats', active: null, chats: [{ id: 'c1', agent: 'claude', slug: null, title: 'T', last: 'One slider replaces three steps.', updatedAt: 1, running: false }] });

    expect((await pending)[0].last).toBe('One slider replaces three steps.');
  });

  it('lists chats through the editor protocol', async () => {
    const { link, sent, hear } = fakeLink();
    const transport = new HostTransport(link);
    const pending = transport.listThreads();

    expect(sent).toEqual([{ kind: 'ai-list' }]);
    hear({ kind: 'ai-chats', active: null, chats: [{ id: 'c1', agent: 'claude', slug: 'pricing', title: 'Cut clicks', updatedAt: 5, running: true }] });

    expect(await pending).toEqual([{ id: 'c1', agent: 'claude', title: 'Cut clicks', last: '', updatedAt: 5, running: true, project: 'pricing' }]);
  });

  it('opens a chat and maps its items', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).history('c1');

    expect(sent).toEqual([{ kind: 'ai-open', chat: 'c1' }]);
    hear({ kind: 'ai-chat', chat: 'other', items: [] });
    hear({
      kind: 'ai-chat',
      chat: 'c1',
      items: [
        { kind: 'user', text: 'hi', context: null },
        { kind: 'agent', text: 'hello' },
        { kind: 'thought', text: 'hmm' },
        { kind: 'tool', tool: { id: 't', title: 'Read a.ts', kind: 'read', status: 'done', diffs: [] } }
      ]
    });

    expect(await pending).toEqual([
      { kind: ItemKind.User, text: 'hi' },
      { kind: ItemKind.Agent, text: 'hello' },
      { kind: ItemKind.Tool, tool: { id: 't', title: 'Read a.ts', state: ToolState.Done } }
    ]);
  });

  it('turns agent events of one chat into thread events', () => {
    const { link, hear } = fakeLink();
    const seen: ThreadEvent[] = [];
    const stop = new HostTransport(link).watch('c1', (event) => seen.push(event));

    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'text', text: 'abc' } });
    hear({ kind: 'ai-event', chat: 'c2', event: { kind: 'text', text: 'not mine' } });
    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'tool', tool: { id: 't', title: 'Edit', kind: 'edit', status: 'running', diffs: [] } } });
    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'done', reason: 'end' } });
    stop();
    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'text', text: 'after stop' } });

    expect(seen).toEqual([
      { kind: EventKind.Delta, text: 'abc' },
      { kind: EventKind.Tool, tool: { id: 't', title: 'Edit', state: ToolState.Running } },
      { kind: EventKind.Finished }
    ]);
  });

  it('sends a message into a chat', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).send('c1', 'make it blue');

    expect(sent).toEqual([{ kind: 'ai-send', text: 'make it blue', context: null, images: [], chat: 'c1' }]);
  });

  it('lists proposals and decides them', async () => {
    const { link, sent, hear } = fakeLink();
    const transport = new HostTransport(link);
    const pending = transport.proposals();
    hear({ kind: 'proposals', proposals: [{ id: 'p1', agent: 'designer', project: 'app', route: '/', line: 'Fewer clicks', variant: 'v1', signal: { kind: 'commit', fingerprint: 'f' }, state: 'ready', at: 'now' }] });
    const [first] = await pending;

    expect(first).toMatchObject({ id: 'p1', title: 'Fewer clicks', state: ProposalState.Ready, route: '/' });

    await transport.decide('p1', Verdict.Accept);
    await transport.decide('p1', Verdict.Discard);

    expect(sent.slice(1)).toEqual([
      { kind: 'proposal-accept', id: 'p1' },
      { kind: 'proposal-discard', id: 'p1' }
    ]);
  });

  it('says Redo is not something the host can do yet', async () => {
    const { link } = fakeLink();

    await expect(new HostTransport(link).decide('p1', Verdict.Redo)).rejects.toThrow(/redo/i);
  });
});
