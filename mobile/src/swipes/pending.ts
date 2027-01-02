import type { Verdict } from '../transport/types';

export type PendingStore = { load: () => Promise<string | null>; save: (text: string) => Promise<void> };

export type Waiting = { id: string; verdict: Verdict; say?: string };

export class Pending {
  private writing: Promise<void> = Promise.resolve();

  private constructor(
    private store: PendingStore,
    private rows: Map<string, Waiting>
  ) {}

  static async open(store: PendingStore): Promise<Pending> {
    try {
      const rows = JSON.parse((await store.load()) ?? '[]') as Waiting[];

      return new Pending(store, new Map(Array.isArray(rows) ? rows.map((row) => [row.id, row]) : []));
    } catch {
      return new Pending(store, new Map());
    }
  }

  add(id: string, verdict: Verdict, say?: string): void {
    this.rows.set(id, { id, verdict, ...(say ? { say } : {}) });
    this.persist();
  }

  remove(id: string): void {
    this.rows.delete(id) && this.persist();
  }

  all(): Waiting[] {
    return [...this.rows.values()];
  }

  saved(): Promise<void> {
    return this.writing;
  }

  private persist(): void {
    const text = JSON.stringify(this.all());
    this.writing = this.writing.then(() => this.store.save(text)).catch(() => undefined);
  }
}
