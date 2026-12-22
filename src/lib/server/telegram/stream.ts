import { TelegramError, type BotApi } from './bot-api';

const MAX_RETRY_WAIT_S = 5;
const MS_PER_SECOND = 1000;

export const EDIT_GAP_MS = 1500;
export const PAGE_CHARS = 3900;

type Page = { id: number; text: string };

export class StreamedReply {
  private text = '';
  private pages: Page[] = [];
  private lastPush = 0;
  private queue: Promise<void> = Promise.resolve();

  constructor(private api: BotApi, private chat: number, private now: () => number = Date.now, private gapMs: number = EDIT_GAP_MS) {}

  add(delta: string): void {
    this.text += delta;
    if (this.now() - this.lastPush >= this.gapMs) {
      this.push();
    }
  }

  private push(): void {
    this.lastPush = this.now();
    this.queue = this.queue.then(() => this.render()).catch(() => undefined);
  }

  private async render(): Promise<void> {
    const wanted = this.text.match(new RegExp(`[\\s\\S]{1,${PAGE_CHARS}}`, 'g')) ?? [];

    for (const [index, text] of wanted.entries()) {
      const page = this.pages[index];
      if (!page) {
        this.pages.push({ id: await this.api.send(this.chat, text), text });
        continue;
      }
      if (page.text !== text) {
        await this.api.edit(this.chat, page.id, text);
        page.text = text;
      }
    }
  }

  async finish(): Promise<void> {
    this.queue = this.queue.then(() => this.render()).catch(async (error: unknown) => {
      if (!(error instanceof TelegramError) || error.retryAfterS === null) {
        throw error;
      }

      await new Promise((resume) => setTimeout(resume, Math.min(error.retryAfterS!, MAX_RETRY_WAIT_S) * MS_PER_SECOND));
      await this.render();
    });
    await this.queue;
  }

  get said(): boolean {
    return this.text.length > 0;
  }
}
