import { isAway } from './away';
import type { Outbox } from './outbox';
import { sendMessage } from './send-message';
import type { Run } from '../state/runs';
import { EventKind, Route, type ThreadEvent, type Attach, type BoardRef, type ImageRef, type Imported, type Item, type Pictures, type FileView, type Proposal, type Rail, type Roster, type Routine, type Session, type Subagent, type Thread, type Transport, Unreachable, type Unsubscribe, type Verdict, type Comments, type Restored, type Versions } from './types';

export type Shelf = {
  load: (name: string) => Promise<string | null>;
  save: (name: string, text: string) => Promise<number>;
  remove: (name: string) => Promise<void>;
  clear: () => Promise<void>;
};

enum Stored {
  Chat = 'chat',
  Picture = 'picture'
}

type Entry = { kind: Stored; bytes: number; at: number };

type Index = { threads: Thread[]; rail?: Rail | null; cards?: Proposal[]; entries: Record<string, Entry> };

export const WRITE_EVERY_MS = 5000;

const INDEX = 'index';
const CAP_BYTES = 200 * 1024 * 1024;
const UNREACHABLE = "Can't reach your computer.";
const PICTURES_NEED_COMPUTER = 'Pictures need your computer to be reachable. Send them when it is back.';
const PICTURE_NOT_SAVED = 'This picture is on your computer.';

const DROPPED_FIRST: Record<Stored, number> = { [Stored.Picture]: 0, [Stored.Chat]: 1 };

const nameOf = (kind: Stored, id: string): string => `${kind}-${encodeURIComponent(id)}`;

const empty = (): Index => ({ threads: [], entries: {} });

export class Snapshots {
  private writing: Promise<void> = Promise.resolve();
  private fresh = new Map<string, Item[]>();
  private cooling = new Map<string, ReturnType<typeof setTimeout>>();
  private changed = new Set<string>();
  private indexStale = false;
  private indexSavedAt = 0;
  private age: number;

  private constructor(
    private shelf: Shelf,
    private index: Index,
    private cap: number
  ) {
    this.age = Math.max(0, ...Object.values(index.entries).map((entry) => entry.at));
  }

  static async open(shelf: Shelf, cap: number = CAP_BYTES): Promise<Snapshots> {
    try {
      const held = JSON.parse((await shelf.load(INDEX)) ?? 'null') as Index | null;

      return new Snapshots(shelf, held?.entries ? held : empty(), cap);
    } catch {
      return new Snapshots(shelf, empty(), cap);
    }
  }

  threads(): Thread[] {
    return this.index.threads;
  }

  rail(): Rail | null {
    return this.index.rail ?? null;
  }

  async history(id: string): Promise<Item[]> {
    const fresh = this.fresh.get(id);
    if (fresh) {
      return fresh;
    }

    try {
      return JSON.parse((await this.shelf.load(nameOf(Stored.Chat, id))) ?? '[]') as Item[];
    } catch {
      return [];
    }
  }

  async picture(hash: string): Promise<string | null> {
    await this.writing;

    return this.shelf.load(nameOf(Stored.Picture, hash)).catch(() => null);
  }

  cards(): Proposal[] | null {
    return this.index.cards ?? null;
  }

  keepCards(cards: Proposal[]): void {
    if (JSON.stringify(cards) === JSON.stringify(this.cards())) {
      return;
    }

    this.index.cards = cards;
    this.queue(() => this.saveIndex());
  }

  keepRail(rail: Rail | null): void {
    if (JSON.stringify(rail) === JSON.stringify(this.rail())) {
      return;
    }

    this.index.rail = rail;
    this.queue(() => this.saveIndex());
  }

  keepThreads(threads: Thread[]): void {
    if (JSON.stringify(threads) === JSON.stringify(this.index.threads)) {
      return;
    }

    const listed = new Set(threads.map((thread) => thread.id));
    const gone = this.index.threads.filter((thread) => isAway(thread.id) && !listed.has(thread.id));
    this.index.threads = threads;
    gone.forEach(({ id }) => this.fresh.delete(id));
    this.queue(async () => {
      for (const { id } of gone) {
        await this.drop(nameOf(Stored.Chat, id));
      }
      await this.saveIndex();
    });
  }

  keepHistory(id: string, items: Item[]): void {
    this.fresh.set(id, items);
    this.cooling.has(id) ? this.changed.add(id) : this.write(id);
  }

  keepPicture(hash: string, uri: string): void {
    this.queue(() => this.put(Stored.Picture, hash, uri));
  }

  flush(): Promise<void> {
    [...this.fresh.keys()].forEach((id) => this.queue(() => this.writeChat(id)));
    this.queue(async () => {
      this.indexStale && (await this.saveIndex());
    });

    return this.writing;
  }

  forget(): Promise<void> {
    this.cooling.forEach(clearTimeout);
    this.cooling.clear();
    this.changed.clear();
    this.fresh.clear();
    this.index = empty();
    this.queue(() => this.shelf.clear());

    return this.writing;
  }

  saved(): Promise<void> {
    return this.writing;
  }

  private write(id: string): void {
    const next = () => {
      this.cooling.delete(id);
      this.changed.delete(id) && this.write(id);
    };
    this.cooling.set(id, setTimeout(next, WRITE_EVERY_MS));
    this.queue(() => this.writeChat(id));
  }

  private async drop(name: string): Promise<void> {
    await this.shelf.remove(name);
    delete this.index.entries[name];
  }

  private async writeChat(id: string): Promise<void> {
    const latest = this.fresh.get(id);
    if (!latest) {
      return;
    }

    await this.put(Stored.Chat, id, JSON.stringify(latest));
    this.fresh.get(id) === latest && this.fresh.delete(id);
  }

  private queue(work: () => Promise<unknown>): void {
    this.writing = this.writing.then(work).then(
      () => undefined,
      () => undefined
    );
  }

  private async put(kind: Stored, id: string, text: string): Promise<void> {
    const name = nameOf(kind, id);
    const bytes = await this.shelf.save(name, text);
    const added = !this.index.entries[name];
    this.index.entries[name] = { kind, bytes, at: ++this.age };
    this.indexStale = true;
    const dropped = await this.trim(name);
    const due = added || dropped || Date.now() - this.indexSavedAt >= WRITE_EVERY_MS;
    due && (await this.saveIndex());
  }

  private async trim(newest: string): Promise<boolean> {
    let total = Object.values(this.index.entries).reduce((sum, entry) => sum + entry.bytes, 0);
    const oldest = Object.entries(this.index.entries)
      .filter(([name]) => name !== newest)
      .sort(([, a], [, b]) => DROPPED_FIRST[a.kind] - DROPPED_FIRST[b.kind] || a.at - b.at);
    let dropped = false;

    for (const [name, entry] of oldest) {
      if (total <= this.cap) {
        break;
      }

      await this.shelf.remove(name);
      delete this.index.entries[name];
      total -= entry.bytes;
      dropped = true;
    }

    return dropped;
  }

  private async saveIndex(): Promise<void> {
    await this.shelf.save(INDEX, JSON.stringify(this.index));
    this.indexStale = false;
    this.indexSavedAt = Date.now();
  }
}

const endsTurn = (event: ThreadEvent): boolean => event.kind === EventKind.Finished || (event.kind === EventKind.Working && !event.working);

const REMEMBERED: Record<string, (target: Transport, snapshots: Snapshots) => unknown> = {
  listThreads: (target, snapshots) => async () => {
    const threads = await target.listThreads();
    snapshots.keepThreads(threads);

    return threads;
  },
  watchThreads: (target, snapshots) => {
    const watch = target.watchThreads?.bind(target);

    return watch && ((listener: (list: { threads: Thread[]; rail: Rail | null }) => void) =>
      watch((list) => {
        snapshots.keepThreads(list.threads);
        list.rail && snapshots.keepRail(list.rail);
        listener({ threads: list.threads, rail: list.rail ?? snapshots.rail() });
      }));
  },
  proposals: (target, snapshots) => async () => {
    const cards = await target.proposals();
    snapshots.keepCards(cards);

    return cards;
  },
  history: (target, snapshots) => async (id: string) => {
    const items = await target.history(id);
    snapshots.keepHistory(id, items);

    return items;
  },
  watch: (target, snapshots) => (id: string, onEvent: (event: ThreadEvent) => void) =>
    target.watch(id, (event) => {
      event.kind === EventKind.Mirrored && snapshots.keepHistory(id, event.items);
      endsTurn(event) && void snapshots.flush();
      onEvent(event);
    }),
  image: (target, snapshots) => async (id: string, ref: ImageRef) => {
    const picture = await target.image(id, ref);
    snapshots.keepPicture(ref.hash, picture.uri);

    return picture;
  },
  kept: (_target, snapshots) => (id: string) => snapshots.history(id),
  keptRail: (_target, snapshots) => () => snapshots.rail()
};

export function remembering(inner: Transport, snapshots: Snapshots): Transport {
  return new Proxy(inner, {
    get: (target, property, receiver) => {
      const remembered = REMEMBERED[String(property)];
      if (remembered) {
        return remembered(target, snapshots);
      }

      const value = Reflect.get(target, property, receiver);

      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
}

export class OfflineTransport implements Transport {
  readonly route = Route.Host;

  constructor(
    private snapshots: Snapshots,
    private outbox: Outbox | null
  ) {}

  async listThreads(): Promise<Thread[]> {
    return this.seen();
  }

  watchThreads(listener: (list: { threads: Thread[]; rail: Rail | null }) => void): Unsubscribe {
    listener({ threads: this.seen(), rail: this.snapshots.rail() });

    return () => undefined;
  }

  keptRail(): Rail | null {
    return this.snapshots.rail();
  }

  private seen(): Thread[] {
    return this.snapshots.threads().map((thread) => ({ ...thread, running: false, reachable: undefined, offline: true }));
  }

  async history(threadId: string): Promise<Item[]> {
    return this.snapshots.history(threadId);
  }

  kept(threadId: string): Promise<Item[]> {
    return this.snapshots.history(threadId);
  }

  watch(): Unsubscribe {
    return () => undefined;
  }

  async send(threadId: string, text: string, attach?: Attach): Promise<void> {
    if (!this.outbox) {
      throw new Error(UNREACHABLE);
    }

    if (attach?.pictures?.length) {
      throw new Error(PICTURES_NEED_COMPUTER);
    }

    this.outbox.add(sendMessage(threadId, text, attach));
  }

  async start(_text?: string): Promise<string> {
    throw new Error(UNREACHABLE);
  }

  async adopt(): Promise<string> {
    throw new Error(UNREACHABLE);
  }

  async proposals(): Promise<Proposal[]> {
    const cards = this.snapshots.cards();
    if (!cards) {
      throw new Error(UNREACHABLE);
    }

    return cards;
  }

  async mark(): Promise<void> {
    throw new Unreachable(UNREACHABLE);
  }

  async answer(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async stop(_threadId?: string): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async unqueue(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async editQueued(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  subagents(_onChange: (rows: Subagent[]) => void): Unsubscribe {
    return () => undefined;
  }

  runs(_onChange: (rows: Run[]) => void): Unsubscribe {
    return () => undefined;
  }

  async applyRun(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async discardRun(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async files(): Promise<string[]> {
    throw new Error(UNREACHABLE);
  }

  async image(_threadId: string, ref: ImageRef): Promise<{ uri: string }> {
    const uri = await this.snapshots.picture(ref.hash);
    if (!uri) {
      throw new Error(PICTURE_NOT_SAVED);
    }

    return { uri };
  }

  async file(): Promise<FileView> {
    throw new Error(UNREACHABLE);
  }

  async showOnComputer(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async boards(): Promise<BoardRef[]> {
    throw new Error(UNREACHABLE);
  }

  async sessions(): Promise<Session[]> {
    throw new Error(UNREACHABLE);
  }

  async importSession(): Promise<Imported> {
    throw new Error(UNREACHABLE);
  }

  async retry(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async setFace(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async routines(): Promise<Routine[]> {
    throw new Error(UNREACHABLE);
  }

  async setRoutine(): Promise<Routine[]> {
    throw new Error(UNREACHABLE);
  }

  async rename(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async remove(): Promise<void> {
    throw new Error(UNREACHABLE);
  }


  detail(): Unsubscribe {
    return () => undefined;
  }

  async setDetail(): Promise<void> {}

  async roster(): Promise<Roster> {
    return { team: [], providers: [] };
  }

  async setAgentState(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  policy(): Unsubscribe {
    return () => undefined;
  }

  async setPolicy(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  setup(): Unsubscribe {
    return () => undefined;
  }

  async setConfig(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async setMode(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async upgrade(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async switchAgent(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async decide(_id: string, _verdict: Verdict, _say?: string): Promise<void> {
    throw new Unreachable(UNREACHABLE);
  }

  reviews(): Unsubscribe {
    return () => undefined;
  }

  async undo(): Promise<void> {
    throw new Error(UNREACHABLE);
  }

  async versions(): Promise<Versions> {
    throw new Error(UNREACHABLE);
  }

  async restore(): Promise<Restored> {
    throw new Error(UNREACHABLE);
  }

  async comments(): Promise<Comments> {
    throw new Error(UNREACHABLE);
  }

  async answerComment(): Promise<Comments> {
    throw new Error(UNREACHABLE);
  }

  async pictures(_id: string): Promise<Pictures> {
    throw new Error(UNREACHABLE);
  }
}
