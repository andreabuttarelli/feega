import { b64url, fromB64url, signText, type HostKeyPair } from './host-proof';
import { hostPrimitives as crypto } from './seal-primitives';
import { Side } from './seal-side';

export const SEALED_PREFIX_V2 = 's2.';
export const PROTOCOL_VERSION_V2 = 2;
export const MESSAGE_LIMIT = 2n ** 32n;

const PROTOCOL = `feega-e2ee-v${PROTOCOL_VERSION_V2}`;
const KEY_BYTES = 32;
const COUNTER_BYTES = 8;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const MINIMUM_MESSAGE_BYTES = COUNTER_BYTES + TAG_BYTES;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

const DIRECTION: Record<Side, string> = {
  [Side.Client]: 'client-to-host',
  [Side.Host]: 'host-to-client'
};

export type HelloV2 = { eph: string; v?: number };
export type WelcomeV2 = { eph: string; sig: string; v: number };

const counterBytes = (number: bigint): Uint8Array => {
  const counter = new Uint8Array(COUNTER_BYTES);
  new DataView(counter.buffer).setBigUint64(0, number);

  return counter;
};

const nonceOf = (counter: Uint8Array): Uint8Array => Uint8Array.from([...new Uint8Array(NONCE_BYTES - COUNTER_BYTES), ...counter]);

const aadOf = (side: Side, counter: Uint8Array): Uint8Array => Uint8Array.from([PROTOCOL_VERSION_V2, side, ...counter]);

const isAllZero = (bytes: Uint8Array): boolean => bytes.every((byte) => byte === 0);

export class ChannelV2 {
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
    const sealed = crypto.aeadSeal(this.sendKey, nonceOf(counter), aadOf(this.own, counter), plain);

    return Uint8Array.from([...counter, ...sealed]);
  }

  private open(message: Uint8Array): Uint8Array | null {
    if (message.length < MINIMUM_MESSAGE_BYTES) {
      return null;
    }

    const counter = message.slice(0, COUNTER_BYTES);
    const number = new DataView(counter.buffer).getBigUint64(0);
    if (number <= this.seen || number > this.limit) {
      return null;
    }

    const other = this.own === Side.Client ? Side.Host : Side.Client;
    const plain = crypto.aeadOpen(this.receiveKey, nonceOf(counter), aadOf(other, counter), message.slice(COUNTER_BYTES));
    if (plain) {
      this.seen = number;
    }

    return plain;
  }

  sealText(text: string): string | null {
    const sealed = this.seal(encoder.encode(text));

    return sealed && `${SEALED_PREFIX_V2}${b64url(sealed)}`;
  }

  openText(wire: string): string | null {
    const bytes = wire.startsWith(SEALED_PREFIX_V2) ? fromB64url(wire.slice(SEALED_PREFIX_V2.length)) : null;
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
  crypto.hkdfSha256(shared, crypto.sha256(encoder.encode(transcript)), encoder.encode(`${PROTOCOL}\n${DIRECTION[side]}`), KEY_BYTES);

const keyOf = (value: string): Uint8Array | null => {
  const bytes = fromB64url(value);

  return bytes?.length === KEY_BYTES ? bytes : null;
};

export async function acceptV2(identity: HostKeyPair, hostId: string, hello: HelloV2): Promise<{ welcome: WelcomeV2; channel: ChannelV2 } | null> {
  const peer = keyOf(hello.eph);
  if (!peer) {
    return null;
  }

  const secret = crypto.x25519Secret();
  const eph = b64url(crypto.x25519Public(secret));
  const transcript = `${PROTOCOL}\n${hostId}\n${hello.eph}\n${eph}`;

  try {
    const shared = crypto.x25519Shared(secret, peer);
    if (isAllZero(shared)) {
      return null;
    }

    const channel = new ChannelV2(Side.Host, keyFor(shared, transcript, Side.Host), keyFor(shared, transcript, Side.Client));

    return { welcome: { eph, sig: await signText(identity.privateKey, transcript), v: PROTOCOL_VERSION_V2 }, channel };
  } catch {
    return null;
  }
}
