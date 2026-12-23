import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { randomBytes } from '@noble/ciphers/utils.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { b64url, fromB64url, signText, verifyText, type HostKeyPair } from './host-proof';
import { acceptV2, SEALED_PREFIX_V2 } from './seal-v2';
import { Side } from './seal-side';

export { Side };

export enum Version {
  One = 1,
  Two = 2
}

export const SEALED_PREFIX = 's1.';

const PROTOCOL = 'feega-e2ee-v1';
const KEY_BYTES = 32;
const NONCE_BYTES = 24;
const COUNTER_BYTES = 8;
const COUNTER_SPAN = 2n ** 64n;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export type Hello = { eph: string; v?: number };
export type Welcome = { eph: string; sig: string; v?: number };
export type ClientStart = { hello: { eph: string }; secret: Uint8Array };
export type SealedChannel = { sealText: (text: string) => string | null; openText: (wire: string) => string | null };
export type Accepted = { welcome: Welcome; channel: SealedChannel };

const transcriptOf = (hostId: string, clientEph: string, hostEph: string) => `${PROTOCOL}\n${hostId}\n${clientEph}\n${hostEph}`;

const keyOf = (value: string): Uint8Array | null => {
  const bytes = fromB64url(value);

  return bytes?.length === KEY_BYTES ? bytes : null;
};

export class Channel {
  private sent = 0n;
  private seen = 0n;

  constructor(
    private readonly own: Side,
    private readonly sendKey: Uint8Array,
    private readonly receiveKey: Uint8Array
  ) {}

  private aadOf(side: Side, counter: Uint8Array): Uint8Array {
    return Uint8Array.from([side, ...counter]);
  }

  seal(plain: Uint8Array): Uint8Array {
    this.sent += 1n;
    const counter = new Uint8Array(COUNTER_BYTES);
    new DataView(counter.buffer).setBigUint64(0, this.sent % COUNTER_SPAN);
    const nonce = randomBytes(NONCE_BYTES);
    const sealed = xchacha20poly1305(this.sendKey, nonce, this.aadOf(this.own, counter)).encrypt(plain);

    return Uint8Array.from([...counter, ...nonce, ...sealed]);
  }

  open(message: Uint8Array): Uint8Array | null {
    if (message.length <= COUNTER_BYTES + NONCE_BYTES) {
      return null;
    }

    const counter = message.slice(0, COUNTER_BYTES);
    const number = new DataView(counter.buffer).getBigUint64(0);
    if (number <= this.seen) {
      return null;
    }

    const nonce = message.slice(COUNTER_BYTES, COUNTER_BYTES + NONCE_BYTES);
    const other = this.own === Side.Client ? Side.Host : Side.Client;

    try {
      const plain = xchacha20poly1305(this.receiveKey, nonce, this.aadOf(other, counter)).decrypt(message.slice(COUNTER_BYTES + NONCE_BYTES));
      this.seen = number;

      return plain;
    } catch {
      return null;
    }
  }

  sealText(text: string): string {
    return `${SEALED_PREFIX}${b64url(this.seal(encoder.encode(text)))}`;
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

export const isSealed = (text: string): boolean => text.startsWith(SEALED_PREFIX) || text.startsWith(SEALED_PREFIX_V2);

function channelOf(own: Side, shared: Uint8Array, transcript: string): Channel {
  const keys = hkdf(sha256, shared, sha256(encoder.encode(transcript)), encoder.encode(PROTOCOL), KEY_BYTES * 2);
  const toHost = keys.slice(0, KEY_BYTES);
  const toClient = keys.slice(KEY_BYTES);

  return own === Side.Client ? new Channel(own, toHost, toClient) : new Channel(own, toClient, toHost);
}

export function clientStart(): ClientStart {
  const { secretKey, publicKey } = x25519.keygen();

  return { hello: { eph: b64url(publicKey) }, secret: secretKey };
}

async function acceptV1(identity: HostKeyPair, hostId: string, hello: Hello): Promise<{ welcome: Welcome; channel: Channel } | null> {
  const peer = keyOf(hello.eph);
  if (!peer) {
    return null;
  }

  const { secretKey, publicKey } = x25519.keygen();
  const eph = b64url(publicKey);
  const transcript = transcriptOf(hostId, hello.eph, eph);

  try {
    const shared = x25519.getSharedSecret(secretKey, peer);

    return { welcome: { eph, sig: await signText(identity.privateKey, transcript) }, channel: channelOf(Side.Host, shared, transcript) };
  } catch {
    return null;
  }
}

type Accept = (identity: HostKeyPair, hostId: string, hello: Hello) => Promise<Accepted | null>;

const ACCEPT = new Map<unknown, Accept>([
  [undefined, acceptV1],
  [Version.One, acceptV1],
  [Version.Two, acceptV2]
]);

export async function hostAccept(identity: HostKeyPair, hostId: string, hello: Hello): Promise<Accepted | null> {
  return (await ACCEPT.get(hello.v)?.(identity, hostId, hello)) ?? null;
}

export async function clientFinish(hostPublicKey: string, hostId: string, start: ClientStart, welcome: Welcome): Promise<Channel | null> {
  const peer = keyOf(welcome.eph);
  const transcript = transcriptOf(hostId, start.hello.eph, welcome.eph);
  if (!peer || !(await verifyText(hostPublicKey, welcome.sig, transcript))) {
    return null;
  }

  try {
    return channelOf(Side.Client, x25519.getSharedSecret(start.secret, peer), transcript);
  } catch {
    return null;
  }
}
