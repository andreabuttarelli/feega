import { EventEmitter } from 'node:events';
import { isHostPublicKey } from '../../../../packages/share-protocol/src/host-proof';
import type { DeviceBook } from './device-book';
import type { Pairing } from './pairing';
import type { Elsewhere } from './elsewhere';
import type { AwayPhone } from '../peer/away-lines';
import { phoneHears, phoneSays, refusalReason, VIA_PHONE, type Wire } from './phone-standing';
import { proofText, proofValid, type Challenges } from './proof';

export enum SessionKind {
  Device = 'device',
  Enroll = 'enroll'
}

enum Stage {
  Waiting = 'waiting',
  Open = 'open',
  Ended = 'ended'
}

export enum Refusal {
  UnknownDevice = 'unknown-device',
  BadProof = 'bad-proof',
  BadToken = 'bad-token',
  BadKey = 'bad-key',
  Removed = 'removed'
}

export type Where = { addresses: string[]; port: number; label: string; local: string };

export type SessionDeps = { book: DeviceBook; pairing: Pairing; challenges: Challenges; where: () => Where; adopt: (peer: Peer) => void; refuse?: (kind: string) => void; elsewhere?: Elsewhere };

export type SessionIo = { say: (text: string) => void; close: () => void };

const MESSAGE_REFUSED = 'message-refused';
const DEFAULT_NAME = 'Phone';
const NAME_LIMIT = 60;

const refusedBecause = (message: Wire): { why?: string } => {
  const why = refusalReason(message);

  return why ? { why } : {};
};

export class Peer extends EventEmitter {
  constructor(private write: (text: string) => void) {
    super();
  }

  send(text: string): void {
    this.write(text);
  }

  terminate(): void {
    this.emit('close');
  }
}

export class PhoneSession {
  private stage = Stage.Waiting;
  private peer: Peer | null = null;
  private owner: string;
  private challenge = '';
  private away: AwayPhone | null = null;

  constructor(
    private deps: SessionDeps,
    private mode: { kind: SessionKind; deviceId: string },
    private io: SessionIo
  ) {
    this.owner = mode.deviceId;
  }

  get deviceId(): string {
    return this.owner;
  }

  isOpen(): boolean {
    return this.stage === Stage.Open;
  }

  start(): void {
    if (this.mode.kind === SessionKind.Enroll) {
      return;
    }

    if (!this.deps.book.find(this.owner)) {
      this.refuse(Refusal.UnknownDevice);

      return;
    }

    this.challenge = this.deps.challenges.issue(this.owner);
    this.tell({ kind: 'phone-challenge', challenge: this.challenge });
  }

  async receive(message: Wire): Promise<void> {
    if (this.stage === Stage.Ended) {
      return;
    }

    if (this.stage === Stage.Open) {
      this.heard(message);

      return;
    }

    if (message.kind === 'phone-proof' && this.mode.kind === SessionKind.Device) {
      await this.prove(String(message.signature ?? ''));

      return;
    }

    if (message.kind === 'phone-enroll' && this.mode.kind === SessionKind.Enroll) {
      this.enroll(message);
    }
  }

  revoke(): void {
    this.stage !== Stage.Ended && this.refuse(Refusal.Removed);
  }

  end(): void {
    this.stage = Stage.Ended;
    this.away && this.deps.elsewhere?.gone(this.away);
    this.peer?.emit('close');
    this.peer = null;
  }

  private tell(message: Wire): void {
    this.io.say(JSON.stringify(message));
  }

  private refuse(reason: Refusal): void {
    this.tell({ kind: 'phone-refused', reason });
    this.end();
    this.io.close();
  }

  private async prove(signature: string): Promise<void> {
    const device = this.deps.book.find(this.owner);
    const fresh = this.deps.challenges.consume(this.owner, this.challenge);
    const valid = device && fresh && (await proofValid(device.publicKey, signature, proofText(this.deps.book.hostId, device.id, this.challenge)));
    if (!valid) {
      this.refuse(Refusal.BadProof);

      return;
    }

    this.deps.book.touch(this.owner);
    this.tell({ kind: 'phone-ready', ...this.deps.where() });
    this.open();
  }

  private enroll(message: Wire): void {
    const { token, name, publicKey } = message;
    if (typeof token !== 'string' || !this.deps.pairing.redeem(token)) {
      this.refuse(Refusal.BadToken);

      return;
    }

    if (!isHostPublicKey(publicKey)) {
      this.refuse(Refusal.BadKey);

      return;
    }

    const label = typeof name === 'string' && name.trim() ? name.trim().slice(0, NAME_LIMIT) : DEFAULT_NAME;
    const device = this.deps.book.add({ name: label, publicKey });
    this.owner = device.id;
    this.deps.book.touch(device.id);
    this.tell({ kind: 'phone-enrolled', deviceId: device.id, hostId: this.deps.book.hostId, ...this.deps.where() });
    this.open();
  }

  private open(): void {
    this.stage = Stage.Open;
    this.peer = new Peer((text) => this.stage === Stage.Open && this.say(phoneHears(this.deps.elsewhere?.hears(text) ?? text)));
    this.deps.adopt(this.peer);
  }

  private say(text: string | null): void {
    text !== null && this.io.say(text);
  }

  private asAway(): AwayPhone {
    const id = this.owner;
    this.away ??= {
      id,
      paired: () => this.stage === Stage.Open && Boolean(this.deps.book.find(id)),
      hear: (text: string) => this.say(phoneHears(text)),
      tell: (message) => this.tell(message as Wire),
      relist: () => this.heard({ kind: 'ai-list' })
    };

    return this.away;
  }

  private heard(message: Wire): void {
    if (message.kind === 'phone-ping') {
      this.tell({ kind: 'phone-pong' });

      return;
    }

    if (message.kind === 'phone-unpair') {
      this.end();
      this.io.close();
      this.deps.book.remove(this.owner);

      return;
    }

    if (this.deps.elsewhere?.says(message, this.asAway())) {
      return;
    }

    const vetted = phoneSays(message);
    if (!vetted) {
      this.deps.refuse?.(String(message.kind));
      this.tell({ kind: MESSAGE_REFUSED, of: String(message.kind), ...refusedBecause(message), ...(typeof message.cid === 'string' ? { cid: message.cid } : {}) });

      return;
    }

    const { cid } = message;
    const editorMessage = { ...vetted, via: VIA_PHONE };
    if (typeof cid !== 'string') {
      this.peer?.emit('message', JSON.stringify(editorMessage), false);

      return;
    }

    if (this.deps.book.firstDelivery(this.owner, cid)) {
      this.peer?.emit('message', JSON.stringify(editorMessage), false);
    }

    this.tell({ kind: 'phone-ack', cid });
  }
}
