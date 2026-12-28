import type { Outbox } from './outbox';
import { sendMessage } from './send-message';
import type { Run } from '../state/runs';
import { Route, type Attach, type BoardRef, type ImageRef, type Imported, type Item, type Pictures, type FileView, type Proposal, type Roster, type Session, type Subagent, type Thread, type Transport, Unreachable, type Unsubscribe, type Verdict, type Comments, type Restored, type Versions } from './types';

export type SnapshotStore = { load: () => Promise<string | null>; save: (text: string) => Promise<void> };

type Saved = { threads: Thread[]; histories: Record<string, Item[]> };

const THREADS_KEPT = 30;
const ITEMS_KEPT = 60;
const HISTORIES_KEPT = 12;
const UNREACHABLE = "Can't reach your computer.";
const PICTURES_NEED_COMPUTER = 'Pictures need your computer to be reachable. Send them when it is back.';

export class Snapshots {
  private writing: Promise<void> = Promise.resolve();

  private constructor(
    private store: SnapshotStore,
    private rows: Saved
  ) {}

  static async open(store: SnapshotStore): Promise<Snapshots> {
    try {
      const rows = JSON.parse((await store.load()) ?? 'null') as Saved | null;

      return new Snapshots(store, rows?.threads ? { threads: rows.threads, histories: rows.histories ?? {} } : { threads: [], histories: {} });
    } catch {
      return new Snapshots(store, { threads: [], histories: {} });
    }
  }

  threads(): Thread[] {
    return this.rows.threads;
  }

  history(id: string): Item[] {
    return this.rows.histories[id] ?? [];
  }

  keepThreads(threads: Thread[]): void {
    this.rows.threads = threads.slice(0, THREADS_KEPT);
    this.persist();
  }

  keepHistory(id: string, items: Item[]): void {
    const { [id]: _replaced, ...others } = this.rows.histories;
    const recent = Object.entries(others).slice(-(HISTORIES_KEPT - 1));
    this.rows.histories = { ...Object.fromEntries(recent), [id]: items.slice(-ITEMS_KEPT) };
    this.persist();
  }

  saved(): Promise<void> {
    return this.writing;
  }

  private persist(): void {
    const text = JSON.stringify(this.rows);
    this.writing = this.writing.then(() => this.store.save(text)).catch(() => undefined);
  }
}

export function remembering(inner: Transport, snapshots: Snapshots): Transport {
  return new Proxy(inner, {
    get: (target, property, receiver) => {
      if (property === 'listThreads') {
        return async () => {
          const threads = await target.listThreads();
          snapshots.keepThreads(threads);

          return threads;
        };
      }

      if (property === 'history') {
        return async (id: string) => {
          const items = await target.history(id);
          snapshots.keepHistory(id, items);

          return items;
        };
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
    return this.snapshots.threads().map((thread) => ({ ...thread, offline: true }));
  }

  async history(threadId: string): Promise<Item[]> {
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

  async proposals(): Promise<Proposal[]> {
    throw new Error(UNREACHABLE);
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

  async image(): Promise<{ uri: string }> {
    throw new Error(UNREACHABLE);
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
