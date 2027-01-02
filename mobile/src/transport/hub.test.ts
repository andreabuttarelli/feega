import { describe, expect, it } from 'vitest';
import { Hub, inProject, projectNames, type Source } from './hub';
import { CardKind, EventKind, ProposalState, Route, Verdict, type Item, type Proposal, type Rail, type Thread, type ThreadEvent, type Transport } from './types';

const thread = (id: string, project: string, updatedAt: number): Thread => ({ id, agent: 'claude', title: id, last: '', updatedAt, running: false, project });

const proposal = (id: string, project: string): Proposal => ({ id, kind: CardKind.Proposal, chat: null, files: 0, added: null, removed: null, agent: 'designer', title: id, route: '/', summary: '', paths: [], pr: null, note: null, state: ProposalState.Ready, beforeUrl: '', afterUrl: '', project });

const fake = (threads: Thread[], proposals: Proposal[]) => {
  const calls: string[] = [];
  const listeners = new Map<string, (event: ThreadEvent) => void>();
  const transport: Transport = {
    route: Route.Host,
    listThreads: async () => threads,
    history: async (id) => (calls.push(`history:${id}`), [{ kind: 'agent', text: id } as unknown as Item]),
    watch: (id, onEvent) => (listeners.set(id, onEvent), () => void listeners.delete(id)),
    send: async (id, text) => void calls.push(`send:${id}:${text}`),
    start: async (text) => (calls.push(`start:${text}`), 'new'),
    proposals: async () => proposals,
    decide: async (id, verdict) => void calls.push(`decide:${id}:${verdict}`),
    file: async (id, path) => (calls.push(`file:${id}:${path}`), { ok: false, path, reason: '' }),
    image: async (id, ref) => (calls.push(`image:${id}:${ref.hash}`), { uri: 'data:' }),
    showOnComputer: async () => undefined,
    reviews: () => () => undefined,
    undo: async (id) => void calls.push(`undo:${id}`),
    versions: async () => ({ possible: false, say: null, versions: [] }),
    restore: async () => ({ text: '', undo: null }),
    comments: async () => ({ enabled: false, comments: [] }),
    answerComment: async () => ({ enabled: false, comments: [] }),
    pictures: async (id) => (calls.push(`pictures:${id}`), { before: { reason: '' }, after: { reason: '' } }),
    answer: async (id, permission, option) => void calls.push(`answer:${id}:${permission}:${option}`),
    stop: async (id) => void calls.push(`stop:${id}`),
    unqueue: async (id, queued) => void calls.push(`unqueue:${id}:${queued}`),
    retry: async (id) => void calls.push(`retry:${id}`),
    rename: async (id, title) => void calls.push(`rename:${id}:${title}`),
    remove: async (id) => void calls.push(`remove:${id}`),
    editQueued: async (id, queued, text) => void calls.push(`edit:${id}:${queued}:${text}`),
    subagents: () => () => undefined,
    runs: () => () => undefined,
    applyRun: async () => undefined,
    discardRun: async () => undefined,
    files: async () => [],
    boards: async () => [],
    sessions: async () => [],
    importSession: async () => ({ chat: 'imported' }),
    detail: () => () => undefined,
    setDetail: async (level) => void calls.push(`detail:${level}`),
    roster: async () => ({ team: [], providers: [] }),
    setAgentState: async (slug, state) => void calls.push(`state:${slug}:${state}`),
    policy: () => () => undefined,
    setPolicy: async (policy) => void calls.push(`policy:${policy}`),
    setup: () => () => undefined,
    setConfig: async (id, config, value) => void calls.push(`config:${id}:${config}:${value}`),
    setMode: async (id, mode) => void calls.push(`mode:${id}:${mode}`),
    upgrade: async (id) => void calls.push(`upgrade:${id}`),
    setFace: async () => undefined,
    routines: async () => [],
    setRoutine: async () => [],
    switchAgent: async (id, target) => void calls.push(`switch:${id}:${target.provider}`)
  };

  return { transport, calls, listeners };
};

const failing: Transport = {
  route: Route.Host,
  listThreads: async () => Promise.reject(new Error('offline')),
  history: async () => [],
  watch: () => () => undefined,
  send: async () => undefined,
  start: async () => 'x',
  proposals: async () => Promise.reject(new Error('offline')),
  answer: async () => undefined,
  stop: async () => undefined,
  unqueue: async () => undefined,
  retry: async () => undefined,
  rename: async () => undefined,
  remove: async () => undefined,
  editQueued: async () => undefined,
  subagents: () => () => undefined,
  runs: () => () => undefined,
  applyRun: async () => undefined,
  discardRun: async () => undefined,
  files: async () => [],
  boards: async () => [],
  sessions: async () => [],
  importSession: async () => ({ chat: 'x' }),
  detail: () => () => undefined,
  setDetail: async () => undefined,
  decide: async () => undefined,
  file: async (_id: string, path: string) => ({ ok: false as const, path, reason: '' }),
  image: async () => ({ uri: 'data:' }),
  showOnComputer: async () => undefined,
  reviews: () => () => undefined,
  undo: async () => undefined,
  versions: async () => ({ possible: false, say: null, versions: [] }),
  restore: async () => ({ text: '', undo: null }),
  comments: async () => ({ enabled: false, comments: [] }),
  answerComment: async () => ({ enabled: false, comments: [] }),
  pictures: async () => ({ before: { reason: '' }, after: { reason: '' } }),
  roster: async () => ({ team: [], providers: [] }),
  setAgentState: async () => undefined,
  policy: () => () => undefined,
  setPolicy: async () => undefined,
  setup: () => () => undefined,
  setConfig: async () => undefined,
  setMode: async () => undefined,
  upgrade: async () => undefined,
  setFace: async () => undefined,
  routines: async () => [],
  setRoutine: async () => [],
  switchAgent: async () => undefined
};

describe('Hub', () => {
  const a = fake([thread('c1', 'site', 10), thread('c2', 'shop', 30)], [proposal('p1', 'site')]);
  const b = fake([thread('c1', 'blog', 20)], [proposal('p1', 'blog'), proposal('p2', 'blog')]);
  const sources: Source[] = [
    { id: 'mac', label: 'Studio Mac', transport: a.transport },
    { id: 'cloud', label: 'Cloud 1', transport: b.transport }
  ];

  it('sends a retry to the host that owns the chat', async () => {
    const one = fake([], []);
    const two = fake([], []);
    await new Hub([{ id: 'mac', label: 'Mac', transport: one.transport }, { id: 'cloud', label: 'Cloud', transport: two.transport }]).retry('cloud|c1');

    expect(two.calls).toEqual(['retry:c1']);
    expect(one.calls).toEqual([]);
  });

  it('renames and deletes on the host that owns the chat, never on another', async () => {
    const one = fake([], []);
    const two = fake([], []);
    const hub = new Hub([{ id: 'mac', label: 'Mac', transport: one.transport }, { id: 'cloud', label: 'Cloud', transport: two.transport }]);
    await hub.rename('cloud|c1', 'Pricing');
    await hub.remove('cloud|c2');

    expect(two.calls).toEqual(['rename:c1:Pricing', 'remove:c2']);
    expect(one.calls).toEqual([]);
  });

  it('names a delegated run by the host that owns it', async () => {
    const run = { kind: 'peer', from: { slug: 'd', name: 'Designer', provider: 'claude', chat: 'run1' }, peer: 'reply', text: 'ok' } as unknown as Item;
    const owner = fake([], []);
    owner.transport.history = async () => [run];
    const [item] = await new Hub([{ id: 'mac', label: 'Mac', transport: owner.transport }]).history('mac|c1');

    expect(item).toMatchObject({ from: { chat: 'mac|run1' } });
  });

  it('merges the threads of every host, newest first, with ids that cannot collide', async () => {
    const threads = await new Hub(sources).listThreads();

    expect(threads.map((t) => t.id)).toEqual(['mac|c2', 'cloud|c1', 'mac|c1']);
    expect(threads.map((t) => t.project)).toEqual(['shop', 'blog', 'site']);
  });

  it('tags a thread with its host when the host names no project', async () => {
    const lonely = fake([thread('c1', '', 1)], []);
    const [only] = await new Hub([{ id: 'mac', label: 'Studio Mac', transport: lonely.transport }]).listThreads();

    expect(only.project).toBe('Studio Mac');
  });

  it('merges proposals of every host and keeps their project', async () => {
    const all = await new Hub(sources).proposals();

    expect(all.map((p) => [p.id, p.project])).toEqual([
      ['mac|p1', 'site'],
      ['cloud|p1', 'blog'],
      ['cloud|p2', 'blog']
    ]);
  });

  it('keeps going when one host is offline', async () => {
    const hub = new Hub([...sources, { id: 'gone', label: 'Old', transport: failing }]);

    expect((await hub.listThreads()).length).toBe(3);
    expect((await hub.proposals()).length).toBe(3);
  });

  it('fails the proposals when every host fails, so the caller keeps the cards it has', async () => {
    const hub = new Hub([{ id: 'gone', label: 'Old', transport: failing }]);

    await expect(hub.proposals()).rejects.toThrow();
  });

  it('keeps the cards of a host that went away, marked as waiting for it, while the others work', async () => {
    let up = true;
    const flaky: Transport = { ...fake([], [proposal('p1', 'shop')]).transport, proposals: async () => (up ? [proposal('p1', 'shop')] : Promise.reject(new Error('off'))) };
    const hub = new Hub([...sources, { id: 'flaky', label: 'Old Mac', transport: flaky }]);
    expect((await hub.proposals()).some((row) => row.away)).toBe(false);

    up = false;
    const rows = await new Hub([...sources, { id: 'flaky', label: 'Old Mac', transport: flaky }], undefined, hub.cards).proposals();

    expect(rows.filter((row) => row.away === 'Old Mac').map((row) => row.id)).toEqual(['flaky|p1']);
    expect(rows.length).toBe(4);
  });

  it('sends a message, opens a chat and decides on the host that owns it', async () => {
    const hub = new Hub(sources);
    await hub.send('cloud|c1', 'hi');
    await hub.history('mac|c2');
    await hub.decide('cloud|p2', Verdict.Accept);
    await hub.pictures('cloud|p2');

    expect(b.calls).toEqual(['send:c1:hi', 'decide:p2:accept', 'pictures:p2']);
    expect(a.calls).toEqual(['history:c2']);
  });

  it('answers, stops and unqueues on the host that owns the chat', async () => {
    const hub = new Hub(sources);
    await hub.answer('cloud|c1', 'q1', 'yes');
    await hub.stop('cloud|c1');
    await hub.unqueue('mac|c2', 'm1');

    expect(b.calls).toEqual(expect.arrayContaining(['answer:c1:q1:yes', 'stop:c1']));
    expect(a.calls).toContain('unqueue:c2:m1');
  });

  it('routes the events of one chat to its watcher', () => {
    const seen: ThreadEvent[] = [];
    new Hub(sources).watch('cloud|c1', (event) => seen.push(event));
    b.listeners.get('c1')!({ kind: EventKind.Finished });

    expect(seen).toEqual([{ kind: EventKind.Finished }]);
  });

  it('refuses an id from a host it does not know', async () => {
    await expect(new Hub(sources).send('ghost|c1', 'hi')).rejects.toThrow(/ghost/);
  });

  it('shows one group when two computers send the same synced rail', () => {
    const watches = new Map<string, (list: { threads: Thread[]; rail: Rail | null }) => void>();
    const withWatch = (id: string, threads: Thread[]): Transport => ({
      ...fake([], []).transport,
      listThreads: async () => threads,
      watchThreads: (listener) => {
        watches.set(id, listener);

        return () => undefined;
      }
    });
    const hub = new Hub([
      { id: 'mac', label: 'Mac', transport: withWatch('mac', [thread('a', 'site', 1)]) },
      { id: 'pc', label: 'PC', transport: withWatch('pc', [thread('b', 'blog', 2)]) }
    ]);
    const lists: { threads: Thread[]; rail: Rail | null }[] = [];
    const stop = hub.watchThreads((list) => lists.push(list));
    const groups = [{ id: 'g1', name: 'Work', chats: ['a', 'b'] }];
    const synced = { groups: [{ id: 'g1', name: 'Work', chats: ['a', 'b'], at: 1, since: 1 }], pins: [{ id: 'g1', at: 1, order: 0 }] };
    watches.get('mac')!({ threads: [thread('a', 'site', 1)], rail: { groups, pins: ['g1'], synced } });
    watches.get('pc')!({ threads: [thread('b', 'blog', 2)], rail: { groups, pins: ['g1'], synced } });
    const seen = lists.at(-1)!;

    expect(seen.rail!.groups).toEqual([{ id: 'g1', name: 'Work', chats: ['mac|a', 'pc|b'] }]);
    expect(seen.rail!.pins).toEqual(['g1']);
    stop();
  });

  it('merges synced rails so removals and names win over the other computer, whichever arrives first', () => {
    const watches = new Map<string, (list: { threads: Thread[]; rail: Rail | null }) => void>();
    const withWatch = (id: string, threads: Thread[]): Transport => ({
      ...fake([], []).transport,
      listThreads: async () => threads,
      watchThreads: (listener) => {
        watches.set(id, listener);

        return () => undefined;
      }
    });
    const hub = new Hub([
      { id: 'mac', label: 'Mac', transport: withWatch('mac', [thread('a', 'site', 1), thread('b', 'site', 2)]) },
      { id: 'pc', label: 'PC', transport: withWatch('pc', [thread('c', 'blog', 3), thread('d', 'blog', 4)]) }
    ]);
    const lists: { threads: Thread[]; rail: Rail | null }[] = [];
    const stop = hub.watchThreads((list) => lists.push(list));
    const pcRail: Rail = {
      groups: [{ id: 'g1', name: 'Old', chats: ['a', 'b', 'c'] }, { id: 'g2', name: null, chats: ['c', 'd'] }],
      pins: ['g1', 'a'],
      synced: {
        groups: [{ id: 'g1', name: 'Old', chats: ['a', 'b', 'c'], at: 100, since: 100 }, { id: 'g2', name: null, chats: ['c', 'd'], at: 100, since: 100 }],
        pins: [{ id: 'g1', at: 100, order: 0 }, { id: 'a', at: 100, order: 1 }]
      }
    };
    const macRail: Rail = {
      groups: [{ id: 'g1', name: 'New', chats: ['a', 'b'] }],
      pins: ['g1'],
      synced: {
        groups: [{ id: 'g1', name: 'New', chats: ['a', 'b'], at: 200, since: 100 }, { id: 'g2', name: null, chats: ['c', 'd'], at: 200, since: 100, gone: true }],
        pins: [{ id: 'g1', at: 200, order: 0 }, { id: 'a', at: 200, order: 1, gone: true }]
      }
    };
    const macThreads = [thread('a', 'site', 1), thread('b', 'site', 2)];
    const pcThreads = [thread('c', 'blog', 3), thread('d', 'blog', 4)];
    watches.get('pc')!({ threads: pcThreads, rail: pcRail });
    watches.get('mac')!({ threads: macThreads, rail: macRail });
    const first = lists.at(-1)!;

    expect(first.rail!.groups).toEqual([{ id: 'g1', name: 'New', chats: ['mac|a', 'mac|b'] }]);
    expect(first.rail!.pins).toEqual(['g1']);
    expect(first.rail!.synced).toBeDefined();

    watches.get('mac')!({ threads: macThreads, rail: macRail });
    watches.get('pc')!({ threads: pcThreads, rail: pcRail });
    const second = lists.at(-1)!;
    expect(second.rail!.groups).toEqual(first.rail!.groups);
    expect(second.rail!.pins).toEqual(first.rail!.pins);
    stop();
  });

  it('keeps joining rails from computers with no synced rail', () => {
    const watches = new Map<string, (list: { threads: Thread[]; rail: Rail | null }) => void>();
    const withWatch = (id: string, threads: Thread[]): Transport => ({
      ...fake([], []).transport,
      listThreads: async () => threads,
      watchThreads: (listener) => {
        watches.set(id, listener);

        return () => undefined;
      }
    });
    const hub = new Hub([
      { id: 'mac', label: 'Mac', transport: withWatch('mac', [thread('a', 'site', 1)]) },
      { id: 'pc', label: 'PC', transport: withWatch('pc', [thread('b', 'blog', 2)]) }
    ]);
    const lists: { threads: Thread[]; rail: Rail | null }[] = [];
    const stop = hub.watchThreads((list) => lists.push(list));
    watches.get('mac')!({ threads: [thread('a', 'site', 1)], rail: { groups: [{ id: 'g1', name: 'Work', chats: ['a'] }], pins: ['g1'] } });
    watches.get('pc')!({ threads: [thread('b', 'blog', 2)], rail: { groups: [{ id: 'g2', name: null, chats: ['b'] }], pins: ['b'] } });
    const seen = lists.at(-1)!;

    expect(seen.rail!.groups).toEqual([{ id: 'mac|g1', name: 'Work', chats: ['mac|a'] }, { id: 'pc|g2', name: null, chats: ['pc|b'] }]);
    expect(seen.rail!.pins).toEqual(['mac|g1', 'pc|b']);
    stop();
  });
});

describe('inProject', () => {
  const items = [thread('a', 'site', 1), thread('b', 'shop', 2), thread('c', 'site', 3)];

  it('All keeps everything', () => {
    expect(inProject(items, null)).toHaveLength(3);
  });

  it('a project keeps its own', () => {
    expect(inProject(items, 'site').map((t) => t.id)).toEqual(['a', 'c']);
  });
});

describe('a computer that never answers', () => {
  const silent: Transport = { ...failing, listThreads: () => new Promise(() => undefined), proposals: () => new Promise(() => undefined) };

  it('does not stall the others past the timeout', async () => {
    const live = fake([thread('c1', 'site', 1)], [proposal('p1', 'site')]);
    const hub = new Hub(
      [
        { id: 'hung', label: 'Hung', transport: silent },
        { id: 'mac', label: 'Mac', transport: live.transport }
      ],
      20
    );

    expect((await hub.listThreads()).map((t) => t.id)).toEqual(['mac|c1']);
    expect((await hub.proposals()).map((p) => p.id)).toEqual(['mac|p1']);
  });
});

describe('a computer linked to a project', () => {
  it('tags its threads and proposals with that project, whatever the computer reports', async () => {
    const linked = fake([thread('c1', 'whatever', 10)], [proposal('p1', '')]);
    const hub = new Hub([{ id: 'mac', label: 'Studio Mac', project: 'feega-site', transport: linked.transport }]);

    expect((await hub.listThreads()).map((t) => t.project)).toEqual(['feega-site']);
    expect((await hub.proposals()).map((p) => p.project)).toEqual(['feega-site']);
  });

  it('keeps matching by the reported name when no project is linked', async () => {
    const unlinked = fake([thread('c1', 'shop', 10)], []);
    const hub = new Hub([{ id: 'mac', label: 'Studio Mac', project: null, transport: unlinked.transport }]);

    expect((await hub.listThreads()).map((t) => t.project)).toEqual(['shop']);
  });
});

describe('projectNames', () => {
  it('lists each project once, in order of first appearance', () => {
    expect(projectNames([thread('a', 'site', 1), thread('b', 'shop', 2), thread('c', 'site', 3)], [proposal('p', 'blog')])).toEqual(['site', 'shop', 'blog']);
  });
});

describe('Hub and the composer', () => {
  it('edits a waiting message on the host that owns the chat', async () => {
    const a = fake([], []);
    await new Hub([{ id: 'a', label: 'A', transport: a.transport }]).editQueued('a|c1', 'q', 'new text');

    expect(a.calls).toContain('edit:c1:q:new text');
  });

  it('names a delegated chat by its host', async () => {
    const a = fake([{ ...thread('t', 'p', 1), parent: 'root' }], []);
    const [row] = await new Hub([{ id: 'a', label: 'A', transport: a.transport }]).listThreads();

    expect(row.parent).toBe('a|root');
  });
});

describe('agents, models and approvals across computers', () => {
  it('sends the model and mode of a chat to the computer that owns it', async () => {
    const a = fake([], []);
    const b = fake([], []);
    const hub = new Hub([
      { id: 'one', label: 'One', transport: a.transport },
      { id: 'two', label: 'Two', transport: b.transport }
    ]);
    await hub.setConfig('two|c9', 'model', 'haiku');
    await hub.setMode('one|c1', 'plan');
    await hub.upgrade('two|c9');
    await hub.switchAgent('two|c9', { provider: 'codex' });

    expect(a.calls).toEqual(['mode:c1:plan']);
    expect(b.calls).toEqual(['config:c9:model:haiku', 'upgrade:c9', 'switch:c9:codex']);
  });

  it('keeps the team and the approvals policy on the first computer', async () => {
    const a = fake([], []);
    const b = fake([], []);
    const hub = new Hub([
      { id: 'one', label: 'One', transport: a.transport },
      { id: 'two', label: 'Two', transport: b.transport }
    ]);
    await hub.setPolicy('edits');
    await hub.setAgentState('designer', 'off' as never);

    expect(a.calls).toEqual(['policy:edits', 'state:designer:off']);
    expect(b.calls).toEqual([]);
  });
});

describe('an unreachable computer', () => {
  it('never takes the team, the policy or a new chat from one that works', async () => {
    const gone = fake([], []);
    const live = fake([], []);
    const hub = new Hub([
      { id: 'old', label: 'Mac', reachable: false, transport: gone.transport },
      { id: 'new', label: 'Mac', transport: live.transport }
    ]);
    await hub.setPolicy('edits');
    const chat = await hub.start('hi');

    expect(gone.calls).toEqual([]);
    expect(live.calls).toEqual(['policy:edits', 'start:hi']);
    expect(chat).toBe('new|new');
  });

  it('starts a chat on the chosen computer, and never on another when that one is off', async () => {
    const first = fake([], []);
    const second = fake([], []);
    const sources = (reachable: boolean) => [
      { id: 'studio', label: 'Studio', transport: first.transport },
      { id: 'old', label: 'Old', reachable, transport: second.transport }
    ];

    expect(await new Hub(sources(true)).start('hi', { provider: 'claude', computer: 'old' })).toBe('old|new');
    await expect(new Hub(sources(false)).start('hi', { provider: 'claude', computer: 'old' })).rejects.toThrow('off');
    await expect(new Hub(sources(true)).start('hi', { provider: 'claude', computer: 'unlinked' })).rejects.toThrow('off');
    expect(first.calls).toEqual([]);
  });

  it('still answers for the first computer when none works', async () => {
    const gone = fake([], []);
    await new Hub([{ id: 'old', label: 'Mac', reachable: false, transport: gone.transport }]).setPolicy('edits');

    expect(gone.calls).toEqual(['policy:edits']);
  });
});
