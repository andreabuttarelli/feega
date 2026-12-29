import type { Shelf } from './offline';

type Wire = { kind: string; [field: string]: any };

export type Entry = { cid: string; message: Wire };

const carriesPictures = (entry: Entry): boolean => Array.isArray(entry.message.images) && entry.message.images.length > 0;

type SavedEntry = Entry & { pictured?: true };

export type OutboxStore = {
  load: () => Promise<string | null>;
  save: (text: string) => Promise<void>;
  pictures?: Pick<Shelf, 'load' | 'save' | 'remove'>;
};

const savedEntry = (entry: Entry): SavedEntry => (carriesPictures(entry) ? { ...entry, message: { ...entry.message, images: [] }, pictured: true } : entry);

async function restored({ pictured, ...entry }: SavedEntry, { pictures }: OutboxStore): Promise<Entry> {
  if (!pictured || !pictures) {
    return entry;
  }

  try {
    const images = JSON.parse((await pictures.load(entry.cid)) ?? '[]');

    return { ...entry, message: { ...entry.message, images } };
  } catch {
    return entry;
  }
}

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

      return new Outbox(store, newId, Array.isArray(rows) ? await Promise.all(rows.map((row) => restored(row, store))) : []);
    } catch {
      return new Outbox(store, newId, []);
    }
  }

  add(message: Wire): Entry {
    const entry = { cid: this.newId(), message };
    this.entries.push(entry);
    this.persist();
    carriesPictures(entry) && this.inTurn(() => this.store.pictures?.save(entry.cid, JSON.stringify(message.images)));

    return entry;
  }

  ack(cid: string): void {
    const gone = this.find(cid);
    if (!gone) {
      return;
    }

    this.entries = this.entries.filter((entry) => entry !== gone);
    this.persist();
    carriesPictures(gone) && this.inTurn(() => this.store.pictures?.remove(cid));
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
    const text = JSON.stringify(this.entries.map(savedEntry));
    this.inTurn(() => this.store.save(text));
  }

  private inTurn(work: () => Promise<unknown> | undefined): void {
    this.writing = this.writing.then(async () => void (await work())).catch(() => undefined);
  }
}
