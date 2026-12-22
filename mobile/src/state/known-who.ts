import type { Who } from './who';

export interface WhoStore {
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
}

const KEPT_CHATS = 25;

export class KnownWho {
  private byChat = new Map<string, Who>();
  private writing: Promise<void> = Promise.resolve();

  constructor(
    private store: WhoStore,
    private kept: number = KEPT_CHATS
  ) {}

  of(chat: string): Who | null {
    return this.byChat.get(chat) ?? null;
  }

  remember(chat: string, who: Who): void {
    this.byChat.delete(chat);
    this.byChat.set(chat, who);
    [...this.byChat.keys()].slice(0, Math.max(0, this.byChat.size - this.kept)).forEach((old) => this.byChat.delete(old));
    this.writing = this.store.write(JSON.stringify([...this.byChat])).catch(() => undefined);
  }

  saved(): Promise<void> {
    return this.writing;
  }

  async load(): Promise<void> {
    try {
      const rows = JSON.parse((await this.store.read()) ?? '[]') as [string, Who][];
      rows.forEach(([chat, who]) => this.byChat.has(chat) || this.byChat.set(chat, who));
    } catch {
      return;
    }
  }
}
