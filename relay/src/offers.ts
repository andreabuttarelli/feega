import type { PeerAnswerBody } from '../../packages/share-protocol/src/p2p';

type Waiting = { settle: (answer: PeerAnswerBody | null) => void };

export class Offers {
  private waiting = new Map<string, Waiting>();

  get size(): number {
    return this.waiting.size;
  }

  wait(peerId: string, ms: number): Promise<PeerAnswerBody | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => this.settle(peerId, null), ms);
      this.waiting.set(peerId, { settle: (answer) => (clearTimeout(timer), resolve(answer)) });
    });
  }

  answer(body: PeerAnswerBody): boolean {
    return this.settle(body.peerId, body);
  }

  dropAll(): void {
    [...this.waiting.keys()].forEach((peerId) => this.settle(peerId, null));
  }

  private settle(peerId: string, answer: PeerAnswerBody | null): boolean {
    const held = this.waiting.get(peerId);
    this.waiting.delete(peerId);
    held?.settle(answer);

    return held !== undefined;
  }
}
