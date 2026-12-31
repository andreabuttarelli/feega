import { describe, expect, it } from 'vitest';
import { RunStatus, type Run } from '../state/runs';
import { EmptyTransport } from './empty';
import { TrailTransport } from './trail-transport';
import { Ask, briefOf } from './move-chat';
import { trailsOf, type TextStore } from './trails';
import { CardKind, EventKind, ItemKind, ProposalState, SessionSource, type DirectionSet, type Item, type Proposal, type Session, type Subagent, type Thread, type ThreadEvent, type Transport, type Unsubscribe } from './types';

const memoryStore = (): TextStore => {
  let held: string | null = null;

  return {
    async load() {
      return held;
    },
    async save(text: string) {
      held = text;
    }
  };
};

const userItem = (text: string): Item => ({ kind: ItemKind.User, text });

const threadRow = (id: string, project: string, parent: string | null = null): Thread => ({
  id,
  agent: 'claude',
  title: id,
  last: id,
  updatedAt: 1,
  running: false,
  project,
  parent
});

const proposalRow = (chat: string | null): Proposal => ({
  id: 'p1',
  kind: CardKind.Proposal,
  chat,
  files: 1,
  added: 1,
  removed: 0,
  agent: 'claude',
  title: 'Change',
  route: '/',
  summary: '',
  paths: ['a.ts'],
  pr: null,
  note: null,
  state: ProposalState.Ready,
  beforeUrl: '',
  afterUrl: '',
  project: 'app'
});

const sampleRun = (chat: string | null): Run => ({
  id: 'r1',
  chat,
  agent: 'claude',
  branch: 'main',
  prompt: 'hi',
  status: RunStatus.Working,
  summary: '',
  files: [],
  conflicts: [],
  note: null,
  pr: null
});

const sampleSession: Session = {
  source: SessionSource.ClaudeCode,
  id: 's1',
  title: 'One',
  at: 1,
  count: 2,
  agent: 'claude'
};

const Base = EmptyTransport as unknown as new () => Transport;

class FakeTransport extends Base {
  readonly histories = new Map<string, Item[]>();
  readonly keptMap = new Map<string, Item[]>();
  readonly failHistory = new Set<string>();
  readonly failRemove = new Set<string>();
  readonly removed: string[] = [];
  readonly calls: string[] = [];
  readonly log: string[] = [];
  readonly listeners = new Map<string, Set<(event: ThreadEvent) => void>>();
  rows: Thread[] = [];
  proposalList: Proposal[] = [];
  subagentList: Subagent[] = [];
  runList: Run[] = [];
  reviewSets: DirectionSet[] = [];
  importedChat = 'c1';

  async listThreads(): Promise<Thread[]> {
    return this.rows;
  }

  async history(id: string): Promise<Item[]> {
    this.calls.push(`history:${id}`);
    if (this.failHistory.has(id)) {
      throw new Error(`unreachable ${id}`);
    }

    return this.histories.get(id) ?? [];
  }

  async kept(id: string): Promise<Item[]> {
    return this.keptMap.get(id) ?? [];
  }

  watch(id: string, onEvent: (event: ThreadEvent) => void): Unsubscribe {
    this.log.push(`sub:${id}`);
    const bucket = this.listeners.get(id) ?? new Set();
    bucket.add(onEvent);
    this.listeners.set(id, bucket);

    return () => {
      this.log.push(`unsub:${id}`);
      bucket.delete(onEvent);
    };
  }

  emit(id: string, event: ThreadEvent): void {
    for (const listener of this.listeners.get(id) ?? []) {
      listener(event);
    }
  }

  async send(id: string, text: string): Promise<void> {
    this.calls.push(`send:${id}:${text}`);
  }

  readonly noImage = new Set<string>();

  async image(id: string): Promise<{ uri: string }> {
    this.calls.push(`image:${id}`);
    if (this.noImage.has(id)) {
      throw new Error(`no picture in ${id}`);
    }

    return { uri: id };
  }

  async file(id: string, path: string) {
    this.calls.push(`file:${id}:${path}`);

    return { ok: false as const, path, reason: 'none' };
  }

  async versions(id: string) {
    this.calls.push(`versions:${id}`);

    return { possible: true, say: null, versions: [] };
  }

  async restore(id: string, ref: string) {
    this.calls.push(`restore:${id}:${ref}`);

    return { text: '', undo: null };
  }

  async remove(id: string): Promise<void> {
    if (this.failRemove.has(id)) {
      throw new Error(`failed ${id}`);
    }

    this.removed.push(id);
  }

  async proposals(): Promise<Proposal[]> {
    return this.proposalList;
  }

  reviews(id: string, onChange: (sets: DirectionSet[]) => void): Unsubscribe {
    this.calls.push(`reviews:${id}`);
    onChange(this.reviewSets);

    return () => undefined;
  }

  subagents(onChange: (rows: Subagent[]) => void): Unsubscribe {
    onChange(this.subagentList);

    return () => undefined;
  }

  runs(onChange: (rows: Run[]) => void): Unsubscribe {
    onChange(this.runList);

    return () => undefined;
  }

  async importSession() {
    return { chat: this.importedChat };
  }
}

describe('TrailTransport', () => {
  it('passes non-trail ids straight to the inner transport', async () => {
    const inner = new FakeTransport();
    inner.histories.set('c1', [userItem('direct')]);
    const transport = new TrailTransport(inner, trailsOf(memoryStore()));

    expect(await transport.history('c1')).toEqual([userItem('direct')]);
    await transport.send('c1', 'hello');

    expect(inner.calls).toEqual(['history:c1', 'send:c1:hello']);
  });

  it('joins history of all legs in order and falls back to kept for unreachable earlier legs', async () => {
    const inner = new FakeTransport();
    inner.histories.set('c1', [userItem('one')]);
    inner.failHistory.add('c2');
    inner.keptMap.set('c2', [userItem('two-kept')]);
    inner.failHistory.add('c3');
    inner.histories.set('c4', [userItem('four')]);

    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'a' });
    await trails.move('trail-1', { chat: 'c2', project: 'b' });
    await trails.move('trail-1', { chat: 'c3', project: 'c' });
    await trails.move('trail-1', { chat: 'c4', project: 'd' });

    const transport = new TrailTransport(inner, trails);

    expect(await transport.history('trail-1')).toEqual([
      userItem('one'),
      { kind: ItemKind.Moved, project: 'b' },
      userItem('two-kept'),
      { kind: ItemKind.Moved, project: 'c' },
      { kind: ItemKind.Moved, project: 'd' },
      userItem('four')
    ]);
  });

  it('still shows a picture sent before the chat moved', async () => {
    const inner = new FakeTransport();
    inner.noImage.add('c2');
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'a' });
    await trails.move('trail-1', { chat: 'c2', project: 'b' });

    expect(await new TrailTransport(inner, trails).image('trail-1', { hash: 'h', mimeType: 'image/png' })).toEqual({ uri: 'c1' });
  });

  it('never shows the record handed to the next project', async () => {
    const inner = new FakeTransport();
    const brief = briefOf([userItem('make a shop'), userItem('blue please')], 'blue please');
    inner.histories.set('c1', [userItem('make a shop'), userItem('blue please')]);
    inner.histories.set('c2', [userItem(brief), userItem('and a logo')]);
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'a' });
    await trails.move('trail-1', { chat: 'c2', project: 'b' });
    const transport = new TrailTransport(inner, trails);
    const seen: ThreadEvent[] = [];
    transport.watch('trail-1', (event) => seen.push(event));
    inner.emit('c2', { kind: EventKind.Said, text: brief });
    inner.emit('c2', { kind: EventKind.Said, text: 'and a logo' });

    expect(await transport.history('trail-1')).toEqual([
      userItem('make a shop'),
      userItem('blue please'),
      { kind: ItemKind.Moved, project: 'b' },
      userItem('and a logo')
    ]);
    expect(seen).toEqual([{ kind: EventKind.Said, text: 'and a logo' }]);
  });

  it('shows the message that opened the next project, without the record handed with it', async () => {
    const inner = new FakeTransport();
    const brief = briefOf([userItem('make a shop')], 'now in blue', Ask.New);
    inner.histories.set('c1', [userItem('make a shop')]);
    inner.histories.set('c2', [{ kind: ItemKind.User, text: brief, mids: ['m1'] }]);
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'a' });
    await trails.move('trail-1', { chat: 'c2', project: 'b' });

    expect(await new TrailTransport(inner, trails).history('trail-1')).toEqual([
      userItem('make a shop'),
      { kind: ItemKind.Moved, project: 'b' },
      { kind: ItemKind.User, text: 'now in blue', mids: ['m1'] }
    ]);
  });

  it('shows once what the new project already said while the earlier messages were loading', async () => {
    const inner = new FakeTransport();
    const agent = (text: string): Item => ({ kind: ItemKind.Agent, text });
    inner.histories.set('a', [userItem('one')]);
    inner.histories.set('b', [agent('done')]);
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'a', project: 'site' });
    const seen: ThreadEvent[] = [];
    new TrailTransport(inner, trails).watch('trail-1', (event) => seen.push(event));

    await trails.move('trail-1', { chat: 'b', project: 'shop' });
    inner.emit('b', { kind: EventKind.Delta, text: 'done' });
    inner.emit('b', { kind: EventKind.Queue, queue: [] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(seen.filter((event) => event.kind === EventKind.Delta)).toEqual([]);
    expect(seen.filter((event) => event.kind === EventKind.Mirrored)).toHaveLength(1);
    expect(seen.at(-1)).toEqual({ kind: EventKind.Queue, queue: [] });
  });

  it('adds no Moved item for a single leg', async () => {
    const inner = new FakeTransport();
    inner.histories.set('c1', [userItem('only')]);

    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'site' });

    expect(await new TrailTransport(inner, trails).history('trail-1')).toEqual([userItem('only')]);
  });

  it('fails history when the last leg fails', async () => {
    const inner = new FakeTransport();
    inner.histories.set('c1', [userItem('one')]);
    inner.failHistory.add('c2');

    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'a' });
    await trails.move('trail-1', { chat: 'c2', project: 'b' });

    const transport = new TrailTransport(inner, trails);

    await expect(transport.history('trail-1')).rejects.toThrow('unreachable c2');
  });

  it('switches watch from old leg to new leg without losing continuity or forwarding old events', async () => {
    const inner = new FakeTransport();
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'a' });

    const transport = new TrailTransport(inner, trails);
    const seen: string[] = [];
    const stop = transport.watch('trail-1', (event) => {
      if (event.kind === EventKind.Delta) {
        seen.push(event.text);
      }
    });

    inner.emit('c1', { kind: EventKind.Delta, text: 'from-1' });
    await trails.move('trail-1', { chat: 'c2', project: 'b' });

    inner.emit('c1', { kind: EventKind.Delta, text: 'late-1' });
    inner.emit('c2', { kind: EventKind.Delta, text: 'from-2' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(inner.log).toEqual(['sub:c1', 'sub:c2', 'unsub:c1']);
    expect(seen).toEqual(['from-1', 'from-2']);

    stop();
    inner.emit('c2', { kind: EventKind.Delta, text: 'after-stop' });

    expect(inner.log).toEqual(['sub:c1', 'sub:c2', 'unsub:c1', 'unsub:c2']);
    expect(seen).toEqual(['from-1', 'from-2']);
  });

  it('keeps the earlier messages on the page when the new project refreshes its own', async () => {
    const inner = new FakeTransport();
    const agent = (text: string): Item => ({ kind: ItemKind.Agent, text });
    inner.histories.set('a', [userItem('one'), agent('two')]);
    inner.histories.set('b', [userItem(briefOf([userItem('one'), agent('two')], 'one'))]);
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'a', project: 'site' });
    const transport = new TrailTransport(inner, trails);
    const pages: Item[][] = [];
    transport.watch('trail-1', (event) => {
      if (event.kind === EventKind.Mirrored) {
        pages.push(event.items);
      }
    });

    await trails.move('trail-1', { chat: 'b', project: 'shop' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    inner.emit('b', { kind: EventKind.Mirrored, items: [agent('three')] });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const moved = { kind: ItemKind.Moved, project: 'shop' };
    expect(pages[0]).toEqual([userItem('one'), agent('two'), moved]);
    expect(pages[1]).toEqual([userItem('one'), agent('two'), moved, agent('three')]);
  });

  it('shows one row per trail using the last leg present and rewrites parent ids', async () => {
    const inner = new FakeTransport();
    inner.rows = [
      threadRow('c1', 'one'),
      threadRow('c2', 'two'),
      threadRow('child', 'other', 'c1')
    ];

    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'one' });
    await trails.move('trail-1', { chat: 'c2', project: 'two' });
    await trails.move('trail-1', { chat: 'c3', project: 'three' });

    const transport = new TrailTransport(inner, trails);
    const list = await transport.listThreads();

    expect(list).toEqual([
      { ...threadRow('c2', 'two'), id: 'trail-1', title: 'c1' },
      threadRow('child', 'other', 'trail-1')
    ]);
  });

  it('routes other thread calls to the last leg and keeps leg ids for image, file, versions, restore', async () => {
    const inner = new FakeTransport();
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'one' });
    await trails.move('trail-1', { chat: 'c2', project: 'two' });

    const transport = new TrailTransport(inner, trails);

    await transport.send('trail-1', 'hi');
    await transport.image('c1', { hash: 'h', mimeType: 'image/png' });
    await transport.image('trail-1', { hash: 'h', mimeType: 'image/png' });
    await transport.file('c1', 'a.ts');
    await transport.versions('c1');
    await transport.restore('trail-1', 'r1');

    expect(inner.calls).toEqual([
      'send:c2:hi',
      'image:c1',
      'image:c2',
      'file:c1:a.ts',
      'versions:c1',
      'restore:c2:r1'
    ]);
  });

  it('removes every leg then forgets the trail', async () => {
    const inner = new FakeTransport();
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'one' });
    await trails.move('trail-1', { chat: 'c2', project: 'two' });

    const transport = new TrailTransport(inner, trails);
    await transport.remove('trail-1');

    expect(inner.removed).toEqual(['c1', 'c2']);
    expect(trails.of('trail-1')).toBeNull();
  });

  it('keeps remaining legs when removing one leg fails', async () => {
    const inner = new FakeTransport();
    inner.failRemove.add('c2');

    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'one' });
    await trails.move('trail-1', { chat: 'c2', project: 'two' });
    await trails.move('trail-1', { chat: 'c3', project: 'three' });

    const transport = new TrailTransport(inner, trails);

    await expect(transport.remove('trail-1')).rejects.toThrow('failed c2');
    expect(inner.removed).toEqual(['c1']);
    expect(trails.of('trail-1')).toEqual({
      id: 'trail-1',
      legs: [
        { chat: 'c2', project: 'two' },
        { chat: 'c3', project: 'three' }
      ]
    });
  });

  it('rewrites chat ids to trail ids in proposals, reviews, runs, subagents, and importSession', async () => {
    const inner = new FakeTransport();
    inner.proposalList = [proposalRow('c1')];
    inner.reviewSets = [{ id: 'd1', chat: 'c1', title: 'Set', directions: [{ ...proposalRow('c1'), name: 'A' }] }];
    inner.runList = [sampleRun('c1')];
    inner.subagentList = [{ id: 'sub1', chat: 'c1', name: 'Helper', startedAt: 1, status: 'running' }];
    inner.importedChat = 'c1';

    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'c1', project: 'one' });
    const transport = new TrailTransport(inner, trails);

    expect((await transport.proposals())[0].chat).toBe('trail-1');
    expect(await transport.importSession(sampleSession)).toEqual({ chat: 'trail-1' });

    let reviews: DirectionSet[] = [];
    transport.reviews('trail-1', (sets) => {
      reviews = sets;
    });
    expect(reviews[0].chat).toBe('trail-1');
    expect(reviews[0].directions[0].chat).toBe('trail-1');

    let runs: Run[] = [];
    transport.runs((rows) => {
      runs = rows;
    });
    expect(runs[0].chat).toBe('trail-1');

    let subagents: Subagent[] = [];
    transport.subagents((rows) => {
      subagents = rows;
    });
    expect(subagents[0].chat).toBe('trail-1');
  });
});
