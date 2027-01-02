import { describe, expect, it, vi } from 'vitest';
import { HostTransport, type HostLink } from './host';
import { Outbox } from './outbox';
import { EventKind, ItemKind, ProposalState, Route, ToolState, Unreachable, Verdict, type ThreadEvent } from './types';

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

  it('refuses a decision after the close as unreachable, and sends nothing', async () => {
    const { link, drop, sent } = fakeLink();
    const transport = new HostTransport(link);
    drop();

    await expect(transport.decide('p1', Verdict.Discard)).rejects.toBeInstanceOf(Unreachable);
    expect(sent).toEqual([]);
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

  it('lists the empty chat open on the computer', async () => {
    const { link, hear } = fakeLink();
    const pending = new HostTransport(link).listThreads();
    hear({ kind: 'ai-chats', active: 'c2', chats: [{ id: 'c1', agent: 'claude', slug: null, title: 'T', updatedAt: 1, running: false }], draft: { id: 'c2', agent: 'claude', slug: null, title: '', cwd: '/Users/ada/code/shop', updatedAt: 2, running: false } });

    expect((await pending).map((thread) => [thread.id, thread.title, thread.last, thread.project])).toEqual([
      ['c2', 'New chat', '', 'shop'],
      ['c1', 'T', '', '']
    ]);
  });

  it('lists chats through the editor protocol', async () => {
    const { link, sent, hear } = fakeLink();
    const transport = new HostTransport(link);
    const pending = transport.listThreads();

    expect(sent).toEqual([{ kind: 'ai-list' }]);
    hear({ kind: 'ai-chats', active: null, chats: [{ id: 'c1', agent: 'claude', slug: 'designer', cwd: '/Users/ada/code/feega-site', title: 'Cut clicks', updatedAt: 5, running: true }] });

    expect(await pending).toMatchObject([{ id: 'c1', agent: 'claude', title: 'Cut clicks', last: '', updatedAt: 5, running: true, project: 'feega-site', slug: 'designer', parent: null, waiting: false, queued: 0, cwd: '/Users/ada/code/feega-site' }]);
  });

  it('does not mistake the team agent for the project', async () => {
    const { link, hear } = fakeLink();
    const pending = new HostTransport(link).listThreads();
    hear({ kind: 'ai-chats', active: null, chats: [{ id: 'c1', agent: 'claude', slug: 'designer', title: 'T', updatedAt: 1, running: false }] });

    expect((await pending)[0].project).toBe('');
  });

  it('asks to open a chat with a request id that is its own', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).history('c1');
    const [open] = sent;

    expect(open.request).toMatch(/^phone-/);
    hear({ kind: 'ai-chat', chat: 'c1', request: 'request-1', items: [] });
    hear({ kind: 'ai-chat', chat: 'c1', request: open.request, items: [{ kind: 'user', text: 'hi' }] });

    expect(await pending).toEqual([{ kind: 'user', text: 'hi', context: null }]);
  });

  it('opens a chat and maps its items', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).history('c1');

    expect(sent).toEqual([{ kind: 'ai-open', chat: 'c1', request: expect.stringMatching(/^phone-/), light: true }]);
    hear({ kind: 'ai-chat', chat: 'other', items: [] });
    hear({
      kind: 'ai-chat',
      chat: 'c1',
      request: sent[0].request,
      items: [
        { kind: 'user', text: 'hi', context: null },
        { kind: 'agent', text: 'hello' },
        { kind: 'thought', text: 'hmm' },
        { kind: 'tool', tool: { id: 't', title: 'Read a.ts', kind: 'read', status: 'done', diffs: [] } }
      ]
    });

    expect(await pending).toEqual([
      { kind: ItemKind.User, text: 'hi', context: null },
      { kind: ItemKind.Agent, text: 'hello' },
      { kind: ItemKind.Thought, text: 'hmm' },
      { kind: ItemKind.Tool, tool: { id: 't', title: 'Read a.ts', state: ToolState.Done, kind: 'read', diffs: [], command: null, parent: null } }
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
      { kind: EventKind.Tool, tool: { id: 't', title: 'Edit', state: ToolState.Running, kind: 'edit', diffs: [], command: null, parent: null } },
      { kind: EventKind.Finished }
    ]);
  });

  it('sends a message into a chat', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).send('c1', 'make it blue');

    expect(sent).toEqual([{ kind: 'ai-send', text: 'make it blue', context: null, images: [], chat: 'c1' }]);
  });

  const ROW = { id: 'p1', agent: 'designer', project: 'app', route: '/', line: 'Fewer clicks', variant: 'v1', signal: { kind: 'commit', fingerprint: 'f' }, state: 'ready', at: 'now' };
  const RUN = { id: 'r1', chat: 'c9', agent: 'Developer', branch: 'b', prompt: 'Add dark mode', status: 'review', summary: 'Adds dark mode.', plan: [], files: [{ path: 'src/a.ts', kind: 'modified', diff: { path: 'src/a.ts', added: 4, removed: 1, hunks: [] } }], conflicts: [], note: null, pr: null };

  const deckOf = async (link: ReturnType<typeof fakeLink>, rows: unknown[] = [ROW], runs: unknown[] = [RUN], shape: unknown = { p1: { routes: ['/'], files: 2, added: 5, removed: 1 } }, notes: unknown[] = []) => {
    const transport = new HostTransport(link.link);
    const pending = transport.proposals();
    link.hear({ kind: 'proposals', proposals: rows, overview: { shape } });
    link.hear({ kind: 'agent-runs', runs });
    link.hear({ kind: 'swipes', cards: notes });

    return { transport, cards: await pending };
  };

  it('lists the proposals and the finished runs as cards, asking for both', async () => {
    const link = fakeLink();
    const { cards } = await deckOf(link);

    expect(link.sent).toEqual([{ kind: 'proposals-list' }, { kind: 'ai-list' }, { kind: 'swipes-list' }]);
    expect(cards.map((card) => card.id)).toEqual(['p1', 'r1']);
    expect(cards[0]).toMatchObject({ title: 'Fewer clicks', state: ProposalState.Ready, route: '/', files: 2, added: 5, removed: 1 });
    expect(cards[1]).toMatchObject({ files: 1, added: 4, removed: 1, chat: 'c9' });
  });

  it('gives the chat that made a proposal its card', async () => {
    const { cards } = await deckOf(fakeLink(), [{ ...ROW, chat: 'c1' }], []);

    expect(cards.map((card) => card.chat)).toEqual(['c1']);
  });

  const NOTE = { id: 'note:n1', agent: 'designer', title: 'Which one?', at: 5, chat: 'c1', preview: { kind: 'offer', body: 'Two options.', answers: ['Short', 'Clear'] } };

  it('carries the answer to a question, and fails with the reason of the computer', async () => {
    const link = fakeLink();
    const { transport, cards } = await deckOf(link, [], [], {}, [NOTE]);
    expect(cards[0]).toMatchObject({ id: 'note:n1', chat: 'c1', note: 'Two options.', answers: ['Short', 'Clear'] });
    link.sent.length = 0;
    const replied = transport.decide('note:n1', Verdict.Reply, 'Short');
    const { rid } = link.sent[0] as { rid: string };
    expect(link.sent).toEqual([{ kind: 'swipes-reply', rid, text: 'Short', card: { id: 'note:n1' } }]);
    link.hear({ kind: 'swipes-outcome', rid, ok: false, reason: 'Already answered' });

    await expect(replied).rejects.toThrow('Already answered');
  });

  it('keeps a proposal when the user only replies to it', async () => {
    const link = fakeLink();
    const { transport } = await deckOf(link);
    link.sent.length = 0;
    await transport.decide('p1', Verdict.Reply, 'Why this one?');

    expect(link.sent.map((message) => (message as { kind: string }).kind)).toEqual(['ai-send']);
  });

  it('leaves out a run that is still working', async () => {
    const { cards } = await deckOf(fakeLink(), [], [{ ...RUN, status: 'working' }]);

    expect(cards).toEqual([]);
  });

  it('accepts a proposal and a run, and discards them, with the right messages', async () => {
    const link = fakeLink();
    const { transport } = await deckOf(link);
    link.sent.length = 0;
    const accepted = transport.decide('p1', Verdict.Accept);
    link.hear({ kind: 'proposals', proposals: [] });
    await accepted;
    const applied = transport.decide('r1', Verdict.Accept);
    link.hear({ kind: 'agent-runs', runs: [] });
    await applied;
    const thrown = transport.decide('p1', Verdict.Discard);
    link.hear({ kind: 'proposals', proposals: [] });
    await thrown;
    const discarded = transport.decide('r1', Verdict.Discard);
    link.hear({ kind: 'agent-runs', runs: [] });
    await discarded;

    expect(link.sent).toEqual([{ kind: 'proposal-accept', id: 'p1' }, { kind: 'agent-run-approve', id: 'r1' }, { kind: 'proposal-discard', id: 'p1' }, { kind: 'agent-run-reject', id: 'r1' }]);
  });

  it('saves a never-suggest rule and declines a proposal or a run', async () => {
    const link = fakeLink();
    const { transport } = await deckOf(link);
    link.sent.length = 0;
    const droppedProposal = transport.decide('p1', Verdict.Never, 'Fewer clicks');
    link.hear({ kind: 'proposals', proposals: [] });
    await droppedProposal;
    const droppedRun = transport.decide('r1', Verdict.Never, 'Add dark mode');
    link.hear({ kind: 'agent-runs', runs: [] });
    await droppedRun;

    expect(link.sent).toEqual([
      { kind: 'never-again-add', text: 'Fewer clicks', where: 'phone' },
      { kind: 'proposal-discard', id: 'p1' },
      { kind: 'never-again-add', text: 'Add dark mode', where: 'phone' },
      { kind: 'agent-run-reject', id: 'r1' }
    ]);
  });

  it('fails an accept when the computer refuses it, with its reason', async () => {
    const link = fakeLink();
    const { transport } = await deckOf(link);
    const accepted = transport.decide('p1', Verdict.Accept);
    link.hear({ kind: 'proposals', proposals: [ROW], refused: 'The page changed since the proposal was made.' });

    await expect(accepted).rejects.toThrow('The page changed since the proposal was made.');
  });

  it('fails a discard when the computer refuses it, with its reason', async () => {
    const link = fakeLink();
    const { transport } = await deckOf(link);
    const discarded = transport.decide('p1', Verdict.Discard);
    link.hear({ kind: 'proposals', proposals: [ROW], refused: 'Disk is read only' });

    await expect(discarded).rejects.toThrow('Disk is read only');
  });

  it('keeps waiting through a list that still holds the proposal', async () => {
    const link = fakeLink();
    const { transport } = await deckOf(link);
    let done = false;
    const accepted = transport.decide('p1', Verdict.Accept).then(() => (done = true));
    link.hear({ kind: 'proposals', proposals: [ROW] });
    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(done).toBe(false);

    link.hear({ kind: 'proposals', proposals: [] });
    await accepted;
  });

  it('asks for another version with a plain message, without waiting', async () => {
    const link = fakeLink();
    const { transport } = await deckOf(link);
    link.sent.length = 0;
    await transport.decide('r1', Verdict.Another);

    expect(link.sent).toEqual([{ kind: 'ai-send', text: 'Make another version of "Add dark mode".', context: null, images: [], chat: 'c9' }]);
  });

  it('sends a tweak as a message about the proposal and withdraws the proposal', async () => {
    const link = fakeLink();
    const { transport } = await deckOf(link);
    link.sent.length = 0;
    await transport.decide('p1', Verdict.Tweak, 'Less bold');

    expect(link.sent.map((each: any) => each.kind)).toEqual(['ai-send', 'proposal-discard']);
    expect(link.sent[0]).toMatchObject({ text: 'Less bold' });
  });

  it('refuses to tweak a card it never listed', async () => {
    await expect(new HostTransport(fakeLink().link).decide('nope', Verdict.Tweak, 'x')).rejects.toThrow(/not in the deck/i);
  });

  it('collects the two pictures of a proposal over the connection', async () => {
    const link = fakeLink();
    const transport = new HostTransport(link.link);
    const pending = transport.pictures('p1');
    link.hear({ kind: 'proposal-picture', id: 'other', side: 'before', png: 'zzz' });
    link.hear({ kind: 'proposal-picture', id: 'p1', side: 'after', png: 'QUJD' });
    link.hear({ kind: 'proposal-picture', id: 'p1', side: 'before', reason: 'The app is not running on the computer.' });

    expect(link.sent).toEqual([{ kind: 'proposal-pictures', id: 'p1' }]);
    expect(await pending).toEqual({ before: { reason: 'The app is not running on the computer.' }, after: { uri: 'data:image/png;base64,QUJD' } });
  });

  it('fails the pictures when the computer refuses the request', async () => {
    const link = fakeLink();
    const pending = new HostTransport(link.link).pictures('p1');
    link.hear({ kind: 'message-refused', of: 'proposal-pictures' });

    await expect(pending).rejects.toThrow();
  });
});

describe('a file a reply named', () => {
  it('asks the computer for the file of a chat and waits for the answer with the same request id', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).file('c1', 'out/a.png', 3);
    hear({ kind: 'phone-file-data', rid: 'someone-else', ok: false, path: 'x', reason: 'no' });
    hear({ kind: 'phone-file-data', rid: sent[0].rid, ok: true, path: 'out/a.png', shape: 'picture', mime: 'image/png', data: 'AAAA', line: 1 });

    expect(sent[0]).toMatchObject({ kind: 'phone-file', chat: 'c1', path: 'out/a.png', line: 3 });
    expect(await pending).toMatchObject({ ok: true, path: 'out/a.png', data: 'AAAA' });
  });

  it('fails with a sentence when the computer will not show it', async () => {
    const { link, hear } = fakeLink();
    const pending = new HostTransport(link).file('c1', 'src/secret.ts');
    hear({ kind: 'message-refused', of: 'phone-file' });

    await expect(pending).rejects.toThrow(/would not show/);
  });

  it('says a private file is private, not only that it was not named', async () => {
    const { link, hear } = fakeLink();
    const pending = new HostTransport(link).file('c1', '.env.local');
    hear({ kind: 'message-refused', of: 'phone-file' });

    await expect(pending).rejects.toThrow(/private/);
  });

  it('fails when the computer goes away while the file is coming', async () => {
    const { link, drop } = fakeLink();
    const pending = new HostTransport(link).file('c1', 'out/a.png');
    drop();

    await expect(pending).rejects.toThrow(/lost|closed/i);
  });

  it('asks the computer to open the file at its line', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).showOnComputer('c1', 'src/a.ts', 9);

    expect(sent).toEqual([{ kind: 'phone-show', chat: 'c1', path: 'src/a.ts', line: 9 }]);
  });
});

describe('chat parity with the editor', () => {
  const permission = { kind: 'permission', id: 'q1', tool: { id: 't', title: 'Run npm test', kind: 'execute', status: 'pending', diffs: [] }, options: [{ id: 'yes', name: 'Allow', allows: true }, { id: 'no', name: 'Reject', allows: false }] };

  it('opens a chat with a waiting permission, an error and a note', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).history('c1');
    hear({ kind: 'ai-chat', chat: 'c1', request: sent[0].request, items: [permission, { kind: 'error', text: 'Rate limited' }, { kind: 'note', text: 'Stopped' }] });

    expect(await pending).toEqual([
      { kind: ItemKind.Permission, id: 'q1', title: 'Run npm test', options: [{ id: 'yes', name: 'Allow', allows: true }, { id: 'no', name: 'Reject', allows: false }], diffs: [] },
      { kind: ItemKind.Error, text: 'Rate limited' },
      { kind: ItemKind.Note, text: 'Stopped' }
    ]);
  });

  it('turns a permission request into an event and hides it once answered', () => {
    const { link, hear } = fakeLink();
    const seen: ThreadEvent[] = [];
    new HostTransport(link).watch('c1', (event) => seen.push(event));
    hear({ kind: 'ai-event', chat: 'c1', event: { ...permission, kind: 'permission' } });

    expect(seen).toEqual([{ kind: EventKind.Permission, id: 'q1', title: 'Run npm test', options: permission.options, diffs: [] }]);
  });

  it('carries the diff and every option the agent offers', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).history('c1');
    const options = [{ id: 'once', name: 'Allow once', allows: true }, { id: 'always', name: 'Always allow', allows: true }, { id: 'no', name: 'Reject', allows: false }];
    const edit = { kind: 'permission', id: 'q2', tool: { id: 't', title: 'Edit a.ts', kind: 'edit', status: 'pending', diffs: [{ path: 'a.ts', before: 'old', after: 'new' }] }, options };
    hear({ kind: 'ai-chat', chat: 'c1', request: sent[0].request, items: [edit] });

    expect(await pending).toEqual([{ kind: ItemKind.Permission, id: 'q2', title: 'Edit a.ts', options, diffs: [{ path: 'a.ts', before: 'old', after: 'new' }] }]);
  });

  it('reports a failed run and a notice as items', () => {
    const { link, hear } = fakeLink();
    const seen: ThreadEvent[] = [];
    new HostTransport(link).watch('c1', (event) => seen.push(event));
    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'failed', reason: 'No login' } });
    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'notice', text: 'Compacted' } });

    expect(seen).toEqual([{ kind: EventKind.Failed, text: 'No login' }, { kind: EventKind.Notice, text: 'Compacted' }]);
  });

  it('follows whether the agent is working and what is queued', () => {
    const { link, hear } = fakeLink();
    const seen: ThreadEvent[] = [];
    new HostTransport(link).watch('c1', (event) => seen.push(event));
    hear({ kind: 'ai-chat', chat: 'c1', state: 'busy', items: [], queue: [{ id: 'm1', text: 'and the footer', images: 0, files: 0, atNextStep: true }] });
    hear({ kind: 'ai-state', chat: 'c1', state: 'ready' });
    hear({ kind: 'ai-queue', chat: 'c1', queue: [] });
    hear({ kind: 'ai-state', chat: 'c2', state: 'busy' });

    expect(seen).toEqual([
      { kind: EventKind.Working, working: true },
      { kind: EventKind.Queue, queue: [{ id: 'm1', text: 'and the footer', atNextStep: true }] },
      { kind: EventKind.Working, working: false },
      { kind: EventKind.Queue, queue: [] }
    ]);
  });

  it('answers a permission, stops a run and drops a queued message', async () => {
    const { link, sent } = fakeLink();
    const transport = new HostTransport(link);
    await transport.answer('c1', 'q1', 'yes');
    await transport.answer('c1', 'q1', null);
    await transport.stop('c1');
    await transport.unqueue('c1', 'm1');

    expect(sent).toEqual([
      { kind: 'ai-answer', id: 'q1', optionId: 'yes', chat: 'c1' },
      { kind: 'ai-answer', id: 'q1', optionId: null, chat: 'c1' },
      { kind: 'ai-cancel', chat: 'c1' },
      { kind: 'ai-queue-remove', id: 'm1', chat: 'c1' }
    ]);
  });
});

describe('starting a chat from the phone', () => {
  it('names the project when the chat is to start in one', () => {
    const { link, sent } = fakeLink();
    void new HostTransport(link).start('make it blue', { provider: 'claude', project: 'landing' });

    expect(sent[0]).toMatchObject({ kind: 'ai-start', project: 'landing' });
  });

  it('fails with a plain note when the computer does not have the project open', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).start('make it blue', { provider: 'claude', project: 'landing' });
    hear({ kind: 'ai-chat', request: sent[0].request, chat: null, refused: 'landing', items: [] });

    await expect(pending).rejects.toThrow('This computer does not have landing open.');
  });

  it('names no project when none is chosen', () => {
    const { link, sent } = fakeLink();
    void new HostTransport(link).start('make it blue');

    expect(sent[0]).not.toHaveProperty('project');
  });

  it('sends the first message to Claude and returns the new chat id', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).start('make it blue');
    const asked = sent[0];

    expect(asked).toMatchObject({ kind: 'ai-start', agent: 'claude' });
    expect(asked.request).toBeTruthy();
    hear({ kind: 'ai-chat', chat: 'other', items: [] });
    hear({ kind: 'ai-chat', request: asked.request, chat: 'new-1', items: [] });

    expect(await pending).toBe('new-1');
    expect(sent[1]).toEqual({ kind: 'ai-send', text: 'make it blue', context: null, images: [], chat: 'new-1' });
  });

  it('adopts a direct conversation through ai-adopt and returns the chat id', async () => {
    const { link, sent, hear } = fakeLink();
    const items = [
      { role: 'user' as const, text: 'hi', mid: 'm1' },
      { role: 'agent' as const, text: 'hello' }
    ];
    const pending = new HostTransport(link).adopt('feega', items);
    const asked = sent[0];

    expect(asked).toMatchObject({ kind: 'ai-adopt', agent: 'feega', items });
    expect(asked.request).toBeTruthy();
    hear({ kind: 'ai-chat', request: asked.request, chat: 'adopted-1', items: [] });

    expect(await pending).toBe('adopted-1');
  });

  it('asks again before falling back, so a slow host never ends up with two chats', async () => {
    vi.useFakeTimers();
    const { link, sent, hear } = fakeLink();
    const items = [
      { role: 'user' as const, text: 'hi', mid: 'm1' },
      { role: 'agent' as const, text: 'hello' }
    ];
    const pending = new HostTransport(link).adopt('feega', items);
    await vi.advanceTimersByTimeAsync(5000);
    const asked = sent.filter((msg) => msg.kind === 'ai-adopt');
    hear({ kind: 'ai-chat', request: asked[1].request, chat: 'adopted-1', items: [] });

    expect(await pending).toBe('adopted-1');
    expect(asked).toHaveLength(2);
    expect(sent.some((msg) => msg.kind === 'ai-start')).toBe(false);
    vi.useRealTimers();
  });

  it('falls back to start and send when an older host refuses ai-adopt', async () => {
    const { link, sent, hear } = fakeLink();
    const items = [
      { role: 'user' as const, text: 'hi', mid: 'm1' },
      { role: 'agent' as const, text: 'hello' },
      { role: 'user' as const, text: 'second', mid: 'm2' }
    ];
    const pending = new HostTransport(link).adopt('feega', items);
    hear({ kind: 'message-refused', of: 'ai-adopt' });
    await new Promise((resolve) => setTimeout(resolve));

    const started = sent.find((msg) => msg.kind === 'ai-start');
    expect(started).toMatchObject({ kind: 'ai-start', agent: 'feega' });
    hear({ kind: 'ai-chat', request: started!.request, chat: 'fallback-1', items: [] });

    expect(await pending).toBe('fallback-1');
    expect(sent.filter((msg) => msg.kind === 'ai-send')).toEqual([
      { kind: 'ai-send', text: 'hi', context: null, images: [], chat: 'fallback-1', mid: 'm1' },
      { kind: 'ai-send', text: 'second', context: null, images: [], chat: 'fallback-1', mid: 'm2' }
    ]);
  });

  it('sends chat on ai-adopt when adopting into an existing chat', async () => {
    const { link, sent, hear } = fakeLink();
    const items = [
      { role: 'user' as const, text: 'hi', mid: 'm1' },
      { role: 'agent' as const, text: 'hello' }
    ];
    const pending = new HostTransport(link).adopt('feega', items, 'existing-1');
    const asked = sent[0];

    expect(asked).toMatchObject({ kind: 'ai-adopt', agent: 'feega', items, chat: 'existing-1' });
    hear({ kind: 'ai-chat', request: asked.request, chat: 'existing-1', items: [] });

    expect(await pending).toBe('existing-1');
  });

  it('never asks an answered message again when an existing chat cannot take it', async () => {
    const { link, sent, hear } = fakeLink();
    const items = [
      { role: 'user' as const, text: 'hi', mid: 'm1' },
      { role: 'agent' as const, text: 'hello' }
    ];
    const pending = new HostTransport(link).adopt('feega', items, 'existing-1');
    hear({ kind: 'message-refused', of: 'ai-adopt' });

    await expect(pending).rejects.toThrow('not in the chat yet');
    expect(sent.some((msg) => msg.kind === 'ai-start' || msg.kind === 'ai-send')).toBe(false);
  });
});


const memoryStore = () => {
  let held: string | null = null;

  return { load: async () => held, save: async (text: string) => void (held = text) };
};

const ackingLink = () => {
  const made = fakeLink();

  return { ...made, link: { ...made.link, acks: true } as HostLink };
};

describe('sending to a computer that acknowledges', () => {
  let n = 0;
  const newId = () => `m${++n}`;

  it('tags the message so the computer can tell a repeat, and stops once it is acknowledged', async () => {
    const outbox = await Outbox.open(memoryStore(), newId);
    const { link, sent, hear } = ackingLink();
    await new HostTransport(link, undefined, outbox).send('t1', 'hello');

    expect(sent).toEqual([{ kind: 'ai-send', text: 'hello', context: null, images: [], chat: 't1', cid: sent[0].cid }]);

    hear({ kind: 'phone-ack', cid: sent[0].cid });

    expect(outbox.waiting()).toEqual([]);
  });

  it('sends again the same message with the same tag when the link comes back before the acknowledgement', async () => {
    const outbox = await Outbox.open(memoryStore(), newId);
    const first = ackingLink();
    await new HostTransport(first.link, undefined, outbox).send('t1', 'hello');
    first.drop();
    const second = ackingLink();
    new HostTransport(second.link, undefined, outbox);

    expect(second.sent).toHaveLength(1);
    expect(second.sent[0].cid).toBe(first.sent[0].cid);
    expect(second.sent[0].text).toBe('hello');
  });

  it('does not send again what was acknowledged', async () => {
    const outbox = await Outbox.open(memoryStore(), newId);
    const first = ackingLink();
    await new HostTransport(first.link, undefined, outbox).send('t1', 'hello');
    first.hear({ kind: 'phone-ack', cid: first.sent[0].cid });
    first.drop();
    const second = ackingLink();
    new HostTransport(second.link, undefined, outbox);

    expect(second.sent).toEqual([]);
  });

  it('keeps a message written while the link is down and sends it when the link is back', async () => {
    const outbox = await Outbox.open(memoryStore(), newId);
    const first = ackingLink();
    const down = new HostTransport(first.link, undefined, outbox);
    first.drop();
    await down.send('t1', 'while away');
    const second = ackingLink();
    new HostTransport(second.link, undefined, outbox);

    expect(first.sent).toEqual([]);
    expect(second.sent.map((m) => m.text)).toEqual(['while away']);
  });

  it('sends in the order written', async () => {
    const outbox = await Outbox.open(memoryStore(), newId);
    const first = ackingLink();
    const down = new HostTransport(first.link, undefined, outbox);
    first.drop();
    await down.send('t1', 'one');
    await down.send('t1', 'two');
    const second = ackingLink();
    new HostTransport(second.link, undefined, outbox);

    expect(second.sent.map((m) => m.text)).toEqual(['one', 'two']);
  });

  it('a link that never acknowledges is sent plainly, as before', async () => {
    const outbox = await Outbox.open(memoryStore(), newId);
    const { link, sent } = fakeLink();
    await new HostTransport(link, undefined, outbox).send('t1', 'hello');

    expect(sent[0]).not.toHaveProperty('cid');
    expect(outbox.waiting()).toEqual([]);
  });
});

describe('removing a computer from the phone', () => {
  it('asks the computer to forget this phone too', () => {
    const { link, sent } = ackingLink();
    new HostTransport(link).leave();

    expect(sent).toEqual([{ kind: 'phone-unpair' }]);
  });
});

describe('everything the desktop thread shows', () => {
  const open = async (items: unknown[]) => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).history('c1');
    hear({ kind: 'ai-chat', chat: 'c1', request: sent[0].request, state: 'idle', items });

    return pending;
  };

  it('reads thoughts, plans and messages between agents', async () => {
    const items = await open([
      { kind: 'thought', text: 'Check the grid.' },
      { kind: 'plan', entries: [{ content: 'Edit grid', status: 'pending' }] },
      { kind: 'peer', from: { slug: 'designer', name: 'Designer', provider: 'claude', chat: 'run1' }, peer: 'reply', text: 'Done.' }
    ]);

    expect(items.map((item) => item.kind)).toEqual([ItemKind.Thought, ItemKind.Plan, ItemKind.Peer]);
    expect(items[2]).toMatchObject({ from: { name: 'Designer', chat: 'run1' }, peer: 'reply' });
  });

  it('keeps the face and launched line of a message from another agent', async () => {
    const face = { shape: 'dome', color: '#ff5100', face: 'happy' };
    const items = await open([
      { kind: 'peer', from: { slug: 'helper', name: 'Helper', provider: 'claude', chat: 'run1', face, launched: 'Haiku 5.5, low' }, peer: 'reply', text: 'Done.' }
    ]);

    expect(items[0]).toMatchObject({ kind: ItemKind.Peer, from: { face, launched: 'Haiku 5.5, low', chat: 'run1' } });
  });

  it('keeps the diffs, command and parent of a tool step', async () => {
    const [item] = await open([{ kind: 'tool', tool: { id: 't', title: 'Edit a.ts', kind: 'edit', status: 'done', diffs: [{ path: 'a.ts', before: 'x', after: 'y' }], command: 'ls', parent: 'p' } }]);

    expect(item).toMatchObject({ tool: { kind: 'edit', diffs: [{ path: 'a.ts', before: 'x', after: 'y' }], command: 'ls', parent: 'p' } });
  });

  it('turns thought and plan events into thread events', () => {
    const { link, hear } = fakeLink();
    const seen: ThreadEvent[] = [];
    new HostTransport(link).watch('c1', (event) => seen.push(event));
    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'thought', text: 'hm' } });
    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'plan', entries: [{ content: 'a', status: 'pending' }] } });

    expect(seen).toEqual([
      { kind: EventKind.Thinking, text: 'hm' },
      { kind: EventKind.Planned, entries: [{ content: 'a', status: 'pending' }] }
    ]);
  });

  it('retries the chat through ai-retry', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).retry('c1');

    expect(sent).toEqual([{ kind: 'ai-retry', chat: 'c1' }]);
  });

  it('renames a chat through ai-rename', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).rename('c1', 'Pricing');

    expect(sent).toEqual([{ kind: 'ai-rename', chat: 'c1', title: 'Pricing' }]);
  });

  it('deletes one chat through ai-delete', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).remove('c1');

    expect(sent).toEqual([{ kind: 'ai-delete', chat: 'c1' }]);
  });

  it('imports with the agent the person picked', async () => {
    const { link, sent } = fakeLink();
    void new HostTransport(link).importSession({ source: 'claude-code' as never, id: 'x', title: '', at: 0, count: 0, agent: 'claude' }, 'codex');

    expect(sent[0]).toMatchObject({ kind: 'import-session', picked: 'codex' });
  });

  it('keeps the imported mark on the messages of an imported conversation', async () => {
    const { link, sent, hear } = fakeLink();
    const history = new HostTransport(link).history('c1');
    hear({ kind: 'ai-chat', request: sent[0].request, chat: 'c1', items: [{ kind: 'user', text: 'old', imported: true }, { kind: 'agent', text: 'new' }] });
    const [first, second] = await history;

    expect(first).toMatchObject({ kind: ItemKind.User, imported: true });
    expect(second).not.toHaveProperty('imported');
  });

  it('asks for the chat detail setting and follows it', () => {
    const { link, sent, hear } = fakeLink();
    const levels: string[] = [];
    new HostTransport(link).detail((level) => levels.push(level));
    hear({ kind: 'settings', values: { 'feegaInspect.chatDetail': 'full' } });

    expect(sent).toEqual([{ kind: 'settings-ask' }]);
    expect(levels).toEqual(['full']);
  });

  it('saves the chat detail as a setting', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).setDetail('steps');

    expect(sent).toEqual([{ kind: 'setting', key: 'feegaInspect.chatDetail', value: 'steps' }]);
  });
});

describe('what the composer asks of the host', () => {
  it('edits a waiting message in its own chat', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).editQueued('c1', 'q1', 'better');

    expect(sent).toEqual([{ kind: 'ai-queue-edit', id: 'q1', text: 'better', chat: 'c1' }]);
  });

  it('sends the context and the project files with the message', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).send('c1', 'look', { context: 'Page: Pricing (/pricing)', files: [{ name: 'a.ts', path: 'src/a.ts' }] });

    expect(sent).toEqual([{ kind: 'ai-send', text: 'look', context: 'Page: Pricing (/pricing)', images: [], chat: 'c1', files: [{ name: 'a.ts', path: 'src/a.ts' }] }]);
  });

  it('sends no files field when there are none', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).send('c1', 'hi');

    expect(sent[0]).not.toHaveProperty('files');
  });

  it('hears the subagents the host reports', () => {
    const { link, hear } = fakeLink();
    const seen: unknown[] = [];
    new HostTransport(link).subagents((rows) => seen.push(rows));
    hear({ kind: 'subagents', subagents: [{ id: 's', chat: 'c1', name: 'Explore', startedAt: 9, status: 'Starting' }] });

    expect(seen).toEqual([[{ id: 's', chat: 'c1', name: 'Explore', startedAt: 9, status: 'Starting' }]]);
  });

  it('finds project files, and answers only its own request', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).files('pric');
    const { request } = sent[0];
    hear({ kind: 'files-found', request: 'someone-else', files: ['x'] });
    hear({ kind: 'files-found', request, files: ['src/pricing.tsx'] });

    expect(sent[0]).toMatchObject({ kind: 'files-find', query: 'pric' });
    expect(await pending).toEqual(['src/pricing.tsx']);
  });

  it('asks for the list of boards and nothing else', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).boards();
    hear({ kind: 'boards-reply', id: sent[0].id, ok: true, boards: [{ id: 'b', title: 'B', items: [{ id: 'i', kind: 'text', content: 'hi', x: 1, y: 2, w: 3, h: 4 }] }] });

    expect(sent[0].ask).toEqual({ op: 'list' });
    expect(await pending).toEqual([{ id: 'b', title: 'B', items: [{ id: 'i', kind: 'text', name: undefined, content: 'hi', x: 1, y: 2, w: 3, h: 4 }] }]);
  });

  it('lists the sessions of this computer and imports one as a chat', async () => {
    const { link, sent, hear } = fakeLink();
    const transport = new HostTransport(link);
    const listed = transport.sessions();
    hear({ kind: 'import-sessions', rows: [{ source: 'claude-code', id: 's1', title: 'Fix it', at: 3, count: 4, agent: 'claude', resumable: true }] });
    const [session] = await listed;
    const imported = transport.importSession(session);
    const { request } = sent[1];
    hear({ kind: 'import-result', error: null });
    hear({ kind: 'ai-chat', request, chat: 'new-chat', items: [] });

    expect(sent[1]).toMatchObject({ kind: 'import-session', source: 'claude-code', id: 's1', picked: null });
    expect(await imported).toEqual({ chat: 'new-chat' });
  });

  it('reports why an import failed', async () => {
    const { link, hear } = fakeLink();
    const imported = new HostTransport(link).importSession({ source: 'codex' as never, id: 'x', title: '', at: 0, count: 0, agent: 'codex' });
    hear({ kind: 'import-result', error: 'That conversation was not found.' });

    expect(await imported).toEqual({ error: 'That conversation was not found.' });
  });
});

describe('a message the relay would refuse', () => {
  it('says so in words and does not queue it for a resend', async () => {
    const { link, sent } = fakeLink();
    const kept: string[] = [];
    const outbox = await Outbox.open({ load: async () => null, save: async (text) => void kept.push(text) }, () => 'm1');
    const transport = new HostTransport({ ...link, acks: true, limit: 100 }, undefined, outbox);

    await expect(transport.send('c1', 'x'.repeat(200))).rejects.toThrow(/too big.*1 MB/i);

    expect(sent).toEqual([]);
    expect(outbox.waiting()).toEqual([]);
  });

  it('sends a message that fits', async () => {
    const { link, sent } = fakeLink();

    await new HostTransport({ ...link, limit: 1000 }).send('c1', 'hi');

    expect(sent).toHaveLength(1);
  });
});

describe('closing the link', () => {
  it('closes the socket under it, as signing out must', () => {
    const { link } = fakeLink();
    let closed = 0;

    new HostTransport({ ...link, close: () => void closed++ }).close();

    expect(closed).toBe(1);
  });
});

describe('starting a chat with an agent of the team or a provider', () => {
  it('starts a team agent on its own provider', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).start('check the grid', { provider: 'codex', slug: 'designer' });

    expect(sent[0]).toMatchObject({ kind: 'ai-start', agent: 'codex', slug: 'designer' });
    hear({ kind: 'ai-chat', request: sent[0].request, chat: 'new-2', items: [] });

    expect(await pending).toBe('new-2');
  });

  it('starts a provider with no slug', () => {
    const { link, sent } = fakeLink();
    void new HostTransport(link).start('hi', { provider: 'gemini' });

    expect(sent[0]).toMatchObject({ kind: 'ai-start', agent: 'gemini' });
    expect(sent[0]).not.toHaveProperty('slug');
  });
});

describe('the roster of agents', () => {
  it('asks for the team and the providers and answers with both', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).roster();

    expect(sent).toEqual([{ kind: 'agent-defs-list' }, { kind: 'ai-list' }]);
    hear({ kind: 'ai-agents', agents: [{ id: 'claude', label: 'Claude Code', installed: true, install: 'npm i -g x', adapter: true }] });
    hear({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Designer', role: 'UI', provider: 'claude', face: 'wide', state: 'hidden' }] });

    expect(await pending).toEqual({
      team: [{ slug: 'designer', name: 'Designer', role: 'UI', provider: 'claude', face: 'wide', color: undefined, state: 'hidden' }],
      providers: [{ id: 'claude', label: 'Claude Code', installed: true, install: 'npm i -g x' }]
    });
  });

  it('sets the state of a team agent', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).setAgentState('designer', 'off' as never);

    expect(sent).toEqual([{ kind: 'agent-state-set', slug: 'designer', state: 'off' }]);
  });
});

describe('the approvals policy', () => {
  it('follows the policy the host reports and saves a change as ai-policy', async () => {
    const { link, sent, hear } = fakeLink();
    const seen: string[] = [];
    const transport = new HostTransport(link);
    transport.policy((policy) => seen.push(policy));
    hear({ kind: 'ai-policy', policy: 'edits' });
    await transport.setPolicy('auto');

    expect(seen).toEqual(['edits']);
    expect(sent).toEqual([{ kind: 'ai-list' }, { kind: 'ai-policy', policy: 'auto' }]);
  });
});

describe('the model, effort and mode of a chat', () => {
  const configs = [{ id: 'model', name: 'Model', category: 'model', current: 'opus', values: [{ id: 'opus', name: 'Opus 5.6', description: '' }] }];

  it('reads them from the chat the host opens and from later config events', () => {
    const { link, hear } = fakeLink();
    const seen: any[] = [];
    new HostTransport(link).setup('c1', (setup) => seen.push(setup));
    hear({ kind: 'ai-chat', chat: 'c1', agent: 'claude', configs, modes: [{ id: 'plan', name: 'Plan', description: '' }], mode: 'plan', items: [], upgrade: { phase: 'offered', to: { id: 'opus', name: 'Opus 5.6' } } });
    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'config', options: [] } });
    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'modes', available: [], current: 'x' } });
    hear({ kind: 'ai-upgrade', chat: 'c1', upgrade: { phase: 'waiting', to: { id: 'opus', name: 'Opus 5.6' } } });
    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'usage', used: 42_000, size: 200_000 } });
    hear({ kind: 'ai-chat', chat: 'other', configs: [], items: [] });

    expect(seen).toEqual([
      { provider: 'claude', configs, modes: [{ id: 'plan', name: 'Plan', description: '' }], mode: 'plan', upgrade: { phase: 'offered', to: { id: 'opus', name: 'Opus 5.6' } }, usage: null },
      { configs: [] },
      { modes: [], mode: 'x' },
      { upgrade: { phase: 'waiting', to: { id: 'opus', name: 'Opus 5.6' } } },
      { usage: { used: 42_000, size: 200_000 } }
    ]);
  });

  it('keeps the maker a model belongs to', () => {
    const { link, hear } = fakeLink();
    const seen: any[] = [];
    new HostTransport(link).setup('c1', (setup) => seen.push(setup));

    hear({ kind: 'ai-event', chat: 'c1', event: { kind: 'config', options: [{ id: 'model', name: 'Model', category: 'model', current: 'a', values: [{ id: 'a', name: 'A', description: '', group: 'OpenAI', credits: 5 }] }] } });

    expect(seen[0].configs[0].values).toEqual([{ id: 'a', name: 'A', description: '', group: 'OpenAI', credits: 5 }]);
  });

  it('reads the usage the chat carries when it opens', () => {
    const { link, hear } = fakeLink();
    const seen: any[] = [];
    new HostTransport(link).setup('c1', (setup) => seen.push(setup));
    hear({ kind: 'ai-chat', chat: 'c1', agent: 'claude', configs: [], modes: [], mode: null, items: [], usage: { used: 10, size: 100 } });

    expect(seen[0].usage).toEqual({ used: 10, size: 100 });
  });

  it('changes the model, the mode and switches to the newer model', async () => {
    const { link, sent } = fakeLink();
    const transport = new HostTransport(link);
    await transport.setConfig('c1', 'model', 'haiku');
    await transport.setMode('c1', 'plan');
    await transport.upgrade('c1');

    expect(sent).toEqual([
      { kind: 'ai-config', id: 'model', value: 'haiku', chat: 'c1' },
      { kind: 'ai-mode', id: 'plan', chat: 'c1' },
      { kind: 'ai-upgrade-switch', chat: 'c1' }
    ]);
  });

  it('lists the team slug, queue and parent of each chat', async () => {
    const { link, hear } = fakeLink();
    const pending = new HostTransport(link).listThreads();
    hear({ kind: 'ai-chats', active: null, chats: [{ id: 'c1', agent: 'claude', slug: 'designer', parent: 'p', queued: 2, title: 'T', updatedAt: 1, running: true }] });

    expect((await pending)[0]).toMatchObject({ slug: 'designer', parent: 'p', queued: 2 });
  });
});

describe('a message the computer refused', () => {
  it('fails a file search with words instead of waiting for ever', async () => {
    const { link, hear } = fakeLink();
    const pending = new HostTransport(link).files('x');
    hear({ kind: 'message-refused', of: 'files-find' });

    await expect(pending).rejects.toThrow(/search/i);
  });

  it('fails a board list the same way', async () => {
    const { link, hear } = fakeLink();
    const boards = new HostTransport(link).boards();
    hear({ kind: 'message-refused', of: 'boards' });

    await expect(boards).rejects.toThrow(/boards/i);
  });

  it('does not fail an ask for another kind', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).files('x');
    hear({ kind: 'message-refused', of: 'boards' });
    hear({ kind: 'files-found', request: sent[0].request, files: ['a'] });

    expect(await pending).toEqual(['a']);
  });

  it('shows a refused message in the chat that is open', () => {
    const { link, hear } = fakeLink();
    const seen: ThreadEvent[] = [];
    new HostTransport(link).watch('c1', (event) => seen.push(event));
    hear({ kind: 'message-refused', of: 'ai-send' });

    expect(seen).toEqual([{ kind: EventKind.Refused, of: 'ai-send', text: expect.stringMatching(/message/i) }]);
  });

  it('stops resending a message the computer refused', async () => {
    const { link, sent, hear } = fakeLink();
    const outbox = await Outbox.open({ load: async () => null, save: async () => undefined }, () => 'm1');
    const transport = new HostTransport({ ...link, acks: true }, undefined, outbox);
    await transport.send('c1', 'hi');
    hear({ kind: 'message-refused', of: 'ai-send', cid: sent[0].cid });

    expect(outbox.waiting()).toEqual([]);
  });
});

const runWire = (patch: Record<string, unknown> = {}) => ({ id: 'r1', chat: 'c1', agent: 'claude', branch: 'feega/r1', prompt: 'p', status: 'review', summary: 's', plan: [], files: [], conflicts: [], note: null, pr: null, ...patch });

describe('apply and discard of a run in a worktree', () => {
  it('sends the approval of the desktop and finishes when the run is gone', async () => {
    const { link, sent, hear } = fakeLink();
    const done = new HostTransport(link).applyRun('r1');
    hear({ kind: 'agent-runs', runs: [runWire({ status: 'applying' })] });
    hear({ kind: 'agent-runs', runs: [] });

    await expect(done).resolves.toBeUndefined();
    expect(sent).toContainEqual({ kind: 'agent-run-approve', id: 'r1' });
  });

  it('says why when the changes of the run meet changes in the project', async () => {
    const { link, hear } = fakeLink();
    const done = new HostTransport(link).applyRun('r1');
    hear({ kind: 'agent-runs', runs: [runWire({ status: 'conflict', conflicts: ['src/a.ts'] })] });

    await expect(done).rejects.toThrow(/src\/a\.ts/);
  });

  it('says why when the desktop could not apply it', async () => {
    const { link, hear } = fakeLink();
    const done = new HostTransport(link).applyRun('r1');
    hear({ kind: 'agent-runs', runs: [runWire({ status: 'failed', note: 'The project changed' })] });

    await expect(done).rejects.toThrow('The project changed');
  });

  it('sends the rejection of the desktop for a discard and waits for the run to go', async () => {
    const { link, sent, hear } = fakeLink();
    let settled = false;
    const done = new HostTransport(link).discardRun('r1').then(() => (settled = true));
    hear({ kind: 'agent-runs', runs: [runWire()] });
    await Promise.resolve();

    expect(settled).toBe(false);

    hear({ kind: 'agent-runs', runs: [] });
    await done;

    expect(sent).toContainEqual({ kind: 'agent-run-reject', id: 'r1' });
  });

  it('applies a run from the Swipes deck through the same checks', async () => {
    const { link, sent, hear } = fakeLink();
    const transport = new HostTransport(link);
    const cards = transport.proposals();
    hear({ kind: 'proposals', proposals: [], overview: { shape: {} } });
    hear({ kind: 'agent-runs', runs: [runWire()] });
    await cards;

    const done = transport.decide('r1', Verdict.Accept);
    hear({ kind: 'agent-runs', runs: [] });
    await done;

    expect(sent).toContainEqual({ kind: 'agent-run-approve', id: 'r1' });
    expect(sent).not.toContainEqual({ kind: 'proposal-accept', id: 'r1' });
  });
});

describe('a private file', () => {
  it('comes back as private, not as a failure to try again', async () => {
    const { link, hear } = fakeLink();
    const pending = new HostTransport(link).file('c1', '.env.local');
    hear({ kind: 'message-refused', of: 'phone-file', why: 'private' });

    await expect(pending).resolves.toMatchObject({ ok: false, private: true, reason: expect.stringContaining('private') });
  });

  it('keeps any other refusal an error', async () => {
    const { link, hear } = fakeLink();
    const pending = new HostTransport(link).file('c1', 'src/a.ts');
    hear({ kind: 'message-refused', of: 'phone-file' });

    await expect(pending).rejects.toThrow();
  });
});

describe('switching the agent of a chat', () => {
  it('asks the computer and settles when the chat comes back with the new agent', async () => {
    const { link, sent, hear } = fakeLink();
    const switching = new HostTransport(link).switchAgent('c1', { provider: 'claude', slug: 'designer' });
    hear({ kind: 'ai-chat', chat: 'other', agent: 'codex', items: [] });
    hear({ kind: 'ai-chat', chat: 'c1', agent: 'claude', items: [] });

    await switching;

    expect(sent).toEqual([{ kind: 'ai-switch', chat: 'c1', agent: 'claude', slug: 'designer' }]);
  });

  it('names no slug for a plain provider', async () => {
    const { link, sent, hear } = fakeLink();
    const switching = new HostTransport(link).switchAgent('c1', { provider: 'codex' });
    hear({ kind: 'ai-chat', chat: 'c1', agent: 'codex', items: [] });

    await switching;

    expect(sent).toEqual([{ kind: 'ai-switch', chat: 'c1', agent: 'codex' }]);
  });

  it('fails when the computer refuses', async () => {
    const { link, hear } = fakeLink();
    const switching = new HostTransport(link).switchAgent('c1', { provider: 'grok' });
    hear({ kind: 'message-refused', of: 'ai-switch' });

    await expect(switching).rejects.toThrow(/would not switch/);
  });
});

describe('pictures in a chat', () => {
  const HASH = 'a'.repeat(64);

  it('sends the pictures with the message', async () => {
    const { link, sent } = fakeLink();
    await new HostTransport(link).send('c1', 'look', { context: null, files: [], pictures: [{ mimeType: 'image/jpeg', data: 'AAAA' }] });

    expect(sent[0].images).toEqual([{ mimeType: 'image/jpeg', data: 'AAAA' }]);
  });

  it('shows the pictures a sent message carries, by hash', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).history('c1');
    hear({ kind: 'ai-chat', request: sent[0].request, chat: 'c1', items: [{ kind: 'user', text: 'look', images: [{ hash: HASH, mimeType: 'image/jpeg' }] }] });

    expect(await pending).toEqual([{ kind: ItemKind.User, text: 'look', context: null, images: [{ hash: HASH, mimeType: 'image/jpeg' }] }]);
  });

  it('fetches a picture by hash and returns it ready to show', async () => {
    const { link, sent, hear } = fakeLink();
    const pending = new HostTransport(link).image('c1', { hash: HASH, mimeType: 'image/jpeg' });

    expect(sent).toEqual([{ kind: 'ai-image-get', image: { hash: HASH, mimeType: 'image/jpeg' } }]);
    hear({ kind: 'ai-image-data', hash: 'b'.repeat(64), mimeType: 'image/jpeg', data: 'OTHER' });
    hear({ kind: 'ai-image-data', hash: HASH, mimeType: 'image/jpeg', data: 'AAAA' });

    expect(await pending).toEqual({ uri: 'data:image/jpeg;base64,AAAA' });
  });

  it('says a picture is too big to fetch instead of waiting for it', async () => {
    const { link, hear } = fakeLink();
    const pending = new HostTransport(link).image('c1', { hash: HASH, mimeType: 'image/png' });
    hear({ kind: 'ai-image-data', hash: HASH, mimeType: 'image/png', tooBig: true });

    await expect(pending).rejects.toThrow(/too big/i);
  });

  it('says whether the agent reads images, from the chat and from its state', () => {
    const { link, hear } = fakeLink();
    const seen: any[] = [];
    new HostTransport(link).setup('c1', (setup) => seen.push(setup));
    hear({ kind: 'ai-chat', chat: 'c1', agent: 'claude', images: true, configs: [], items: [] });
    hear({ kind: 'ai-state', chat: 'c1', state: 'idle', images: false });

    expect(seen.map((setup) => setup.images)).toEqual([true, false]);
  });

  it('tells a refused send apart from other refusals', () => {
    const { link, hear } = fakeLink();
    const seen: ThreadEvent[] = [];
    new HostTransport(link).watch('c1', (event) => seen.push(event));
    hear({ kind: 'message-refused', of: 'ai-send' });
    hear({ kind: 'message-refused', of: 'ai-rename' });

    expect(seen.map((event) => (event.kind === EventKind.Refused ? event.of : null))).toEqual(['ai-send', 'ai-rename']);
  });
});

describe('a chat of a project the computer has not opened', () => {
  it('names the chat when it asks for a picture, so the computer can find it', () => {
    const { link, sent } = fakeLink();
    const transport = new HostTransport(link);

    void transport.image('away:k:c1', { hash: 'h', mimeType: 'image/png' }).catch(() => undefined);
    void transport.image('own', { hash: 'i', mimeType: 'image/png' }).catch(() => undefined);

    expect(sent).toEqual([{ kind: 'ai-image-get', image: { hash: 'h', mimeType: 'image/png' }, chat: 'away:k:c1' }, { kind: 'ai-image-get', image: { hash: 'i', mimeType: 'image/png' } }]);
  });
});

describe('a message waiting for its project', () => {
  const memory = () => {
    let text: string | null = null;

    return { load: async () => text, save: async (next: string) => void (text = next) };
  };
  const opened = async () => {
    const fake = fakeLink();
    let id = 0;
    const outbox = await Outbox.open(memory(), () => `c${++id}`);
    const transport = new HostTransport({ ...fake.link, acks: true }, Route.Host, outbox);
    await transport.send('away:k:c1', 'hello');

    return { ...fake, outbox, transport };
  };
  const watched = (transport: HostTransport) => {
    const events: ThreadEvent[] = [];
    transport.watch('away:k:c1', (event) => void events.push(event));

    return events;
  };

  it('says so, also to a screen opened later, until the computer takes it', async () => {
    const { transport, hear, outbox } = await opened();
    hear({ kind: 'phone-held', cid: 'c1', chat: 'away:k:c1' });
    const events = watched(transport);

    expect(events).toEqual([{ kind: EventKind.Held, held: true }]);
    expect(outbox.waiting()).toHaveLength(1);

    hear({ kind: 'phone-ack', cid: 'c1' });
    expect(events.at(-1)).toEqual({ kind: EventKind.Held, held: false });
  });

  it('gives the words back only when the computer confirms it was not sent', async () => {
    const { transport, hear, sent, outbox } = await opened();
    const events = watched(transport);
    hear({ kind: 'phone-held', cid: 'c1', chat: 'away:k:c1' });

    transport.takeBack('away:k:c1');
    expect(sent.at(-1)).toEqual({ kind: 'phone-take-back', chat: 'away:k:c1', cid: 'c1' });
    expect(outbox.waiting()).toHaveLength(1);

    hear({ kind: 'phone-taken-back', cid: 'c1', chat: 'away:k:c1' });
    expect(events.slice(-2)).toEqual([{ kind: EventKind.Held, held: false }, { kind: EventKind.TakenBack, text: 'hello' }]);
    expect(outbox.waiting()).toEqual([]);
  });
});
