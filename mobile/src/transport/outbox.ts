type Wire = { kind: string; [field: string]: any };

export type Entry = { cid: string; message: Wire };

const carriesPictures = (entry: Entry): boolean => Array.isArray(entry.message.images) && entry.message.images.length > 0;

export type OutboxStore = { load: () => Promise<string | null>; save: (text: string) => Promise<void> };

export class Outbox {
  private writing: Promise<void> = Promise.resolve();

  private constructor(
    private store: OutboxStore,
    private newId: () => string,
    private entries: Entry[]
  ) {}

  static async open(store: OutboxStore, newId: () => string): Promise<Outbox> {
    try {
      const rows = JSON.parse((await store.load()) ?? '[]');

      return new Outbox(store, newId, Array.isArray(rows) ? rows : []);
    } catch {
      return new Outbox(store, newId, []);
    }
  }

  add(message: Wire): Entry {
    const entry = { cid: this.newId(), message };
    this.entries.push(entry);
    this.persist();

    return entry;
  }

  ack(cid: string): void {
    const before = this.entries.length;
    this.entries = this.entries.filter((entry) => entry.cid !== cid);
    this.entries.length !== before && this.persist();
  }

  find(cid: string): Entry | undefined {
    return this.entries.find((entry) => entry.cid === cid);
  }

  waiting(): Entry[] {
    return [...this.entries];
  }

  saved(): Promise<void> {
    return this.writing;
  }

  private persist(): void {
    const text = JSON.stringify(this.entries.filter((entry) => !carriesPictures(entry)));
    this.writing = this.writing.then(() => this.store.save(text)).catch(() => undefined);
  }
}
