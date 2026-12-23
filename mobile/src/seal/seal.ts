import { sealCrypto } from './seal-crypto';

export const SEALED_PREFIX = 's2.';
export const HELLO_KIND = 'e2ee';
export const PROTOCOL_VERSION = 2;
export const COUNTER_BYTES = 8;
export const MESSAGE_LIMIT = 2n ** 32n;

const TAG_BYTES = 16;
export const SEALED_OVERHEAD_BYTES = COUNTER_BYTES + TAG_BYTES;

const PROTOCOL = `feega-e2ee-v${PROTOCOL_VERSION}`;
const OLD_PROTOCOL = 'feega-e2ee-v1';
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export enum Side {
  Client = 0,
  Host = 1
}

export enum Refusal {
  HostChanged = 'host-changed',
  HostTooOld = 'host-too-old'
}

const DIRECTION: Record<Side, string> = {
  [Side.Client]: 'client-to-host',
  [Side.Host]: 'host-to-client'
};

export type Hello = { eph: string; v: number };
export type Welcome = { eph: string; sig: string; v?: number };
export type ClientStart = { hello: Hello; secret: Uint8Array };

export function b64url(bytes: Uint8Array): string {
  let text = '';
  bytes.forEach((byte) => (text += String.fromCharCode(byte)));

  return btoa(text).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export function fromB64url(text: string): Uint8Array | null {
  try {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');

    return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

const keyOf = (value: string): Uint8Array | null => {
  const bytes = fromB64url(value);

  return bytes?.length === KEY_BYTES ? bytes : null;
};

const transcriptOf = (protocol: string, hostId: string, clientEph: string, hostEph: string) => `${protocol}\n${hostId}\n${clientEph}\n${hostEph}`;

const isAllZero = (bytes: Uint8Array): boolean => bytes.every((byte) => byte === 0);

const counterBytes = (number: bigint): Uint8Array => {
  const counter = new Uint8Array(COUNTER_BYTES);
  new DataView(counter.buffer).setBigUint64(0, number);

  return counter;
};

const nonceOf = (counter: Uint8Array): Uint8Array => Uint8Array.from([...new Uint8Array(NONCE_BYTES - COUNTER_BYTES), ...counter]);

const aadOf = (side: Side, counter: Uint8Array): Uint8Array => Uint8Array.from([PROTOCOL_VERSION, side, ...counter]);

export class Channel {
  private sent = 0n;
  private seen = 0n;

  constructor(
    private readonly own: Side,
    private readonly sendKey: Uint8Array,
    private readonly receiveKey: Uint8Array,
    private readonly limit: bigint = MESSAGE_LIMIT
  ) {}

  private seal(plain: Uint8Array): Uint8Array | null {
    if (this.sent >= this.limit) {
      return null;
    }

    this.sent += 1n;
    const counter = counterBytes(this.sent);
    const sealed = sealCrypto.aeadSeal(this.sendKey, nonceOf(counter), aadOf(this.own, counter), plain);

    return Uint8Array.from([...counter, ...sealed]);
  }

  private open(message: Uint8Array): Uint8Array | null {
    if (message.length < SEALED_OVERHEAD_BYTES) {
      return null;
    }

    const counter = message.slice(0, COUNTER_BYTES);
    const number = new DataView(counter.buffer).getBigUint64(0);
    if (number <= this.seen || number > this.limit) {
      return null;
    }

    const other = this.own === Side.Client ? Side.Host : Side.Client;
    const plain = sealCrypto.aeadOpen(this.receiveKey, nonceOf(counter), aadOf(other, counter), message.slice(COUNTER_BYTES));
    if (plain) {
      this.seen = number;
    }

    return plain;
  }

  sealText(text: string): string | null {
    const sealed = this.seal(encoder.encode(text));

    return sealed && `${SEALED_PREFIX}${b64url(sealed)}`;
  }

  openText(wire: string): string | null {
    const bytes = wire.startsWith(SEALED_PREFIX) ? fromB64url(wire.slice(SEALED_PREFIX.length)) : null;
    const plain = bytes && this.open(bytes);
    if (!plain) {
      return null;
    }

    try {
      return decoder.decode(plain);
    } catch {
      return null;
    }
  }
}

const keyFor = (shared: Uint8Array, transcript: string, side: Side): Uint8Array =>
  sealCrypto.hkdfSha256(shared, sealCrypto.sha256(encoder.encode(transcript)), encoder.encode(`${PROTOCOL}\n${DIRECTION[side]}`), KEY_BYTES);

export function clientStart(): ClientStart {
  const secret = sealCrypto.x25519Secret();

  return { hello: { eph: b64url(sealCrypto.x25519Public(secret)), v: PROTOCOL_VERSION }, secret };
}

const signedBy = (host: Uint8Array, signature: Uint8Array, text: string): boolean => sealCrypto.ed25519Verify(host, signature, encoder.encode(text));

export function clientFinish(hostPublicKey: string, hostId: string, start: ClientStart, welcome: Welcome): Channel | Refusal {
  const peer = keyOf(welcome.eph);
  const host = keyOf(hostPublicKey);
  const signature = fromB64url(welcome.sig);
  if (!peer || !host || !signature) {
    return Refusal.HostChanged;
  }

  if (welcome.v === undefined) {
    return signedBy(host, signature, transcriptOf(OLD_PROTOCOL, hostId, start.hello.eph, welcome.eph)) ? Refusal.HostTooOld : Refusal.HostChanged;
  }

  const transcript = transcriptOf(PROTOCOL, hostId, start.hello.eph, welcome.eph);
  if (welcome.v !== PROTOCOL_VERSION || !signedBy(host, signature, transcript)) {
    return Refusal.HostChanged;
  }

  try {
    const shared = sealCrypto.x25519Shared(start.secret, peer);
    if (isAllZero(shared)) {
      return Refusal.HostChanged;
    }

    return new Channel(Side.Client, keyFor(shared, transcript, Side.Client), keyFor(shared, transcript, Side.Host));
  } catch {
    return Refusal.HostChanged;
  }
}
