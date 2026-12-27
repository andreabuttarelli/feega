import type { Pending } from './streams';

export type Waiting = { streamId: number; userId: string; pending: Pending; dispatch: () => void };

export class WaitQueue {
  private waiting: Waiting[] = [];

  constructor(private readonly cap: number, private readonly capPerVisitor: number) {}

  refuses(userId: string): boolean {
    return this.waiting.length >= this.cap || this.waiting.filter((each) => each.userId === userId).length >= this.capPerVisitor;
  }

  add(entry: Waiting) {
    this.waiting.push(entry);
  }

  remove(streamId: number): boolean {
    const at = this.waiting.findIndex((each) => each.streamId === streamId);
    at >= 0 && this.waiting.splice(at, 1);

    return at >= 0;
  }

  take(): Waiting | undefined {
    return this.waiting.shift();
  }

  drain(): Waiting[] {
    return this.waiting.splice(0);
  }
}
