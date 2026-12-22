import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { randomBytes } from '@noble/ciphers/utils.js';
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

export const SEALED_PREFIX = 's1.';
export const HELLO_KIND = 'e2ee';

const PROTOCOL = 'feega-e2ee-v1';
const KEY_BYTES = 32;
const NONCE_BYTES = 24;
const COUNTER_BYTES = 8;
const SIDE_CLIENT = 0;
const SIDE_HOST = 1;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export type Welcome = { eph: string; sig: string };
export type ClientStart = { hello: { eph: string }; secret: Uint8Array };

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

export class Channel {
  private sent = 0n;
  private seen = 0n;

  constructor(
    private readonly sendKey: Uint8Array,
    private readonly receiveKey: Uint8Array
  ) {}

  private seal(plain: Uint8Array): Uint8Array {
    this.sent += 1n;
    const counter = new Uint8Array(COUNTER_BYTES);
    new DataView(counter.buffer).setBigUint64(0, this.sent);
    const nonce = randomBytes(NONCE_BYTES);
    const sealed = xchacha20poly1305(this.sendKey, nonce, Uint8Array.from([SIDE_CLIENT, ...counter])).encrypt(plain);

    return Uint8Array.from([...counter, ...nonce, ...sealed]);
  }

  private open(message: Uint8Array): Uint8Array | null {
    if (message.length <= COUNTER_BYTES + NONCE_BYTES) {
      return null;
    }

    const counter = message.slice(0, COUNTER_BYTES);
    const number = new DataView(counter.buffer).getBigUint64(0);
    if (number <= this.seen) {
      return null;
    }

    try {
      const plain = xchacha20poly1305(this.receiveKey, message.slice(COUNTER_BYTES, COUNTER_BYTES + NONCE_BYTES), Uint8Array.from([SIDE_HOST, ...counter])).decrypt(message.slice(COUNTER_BYTES + NONCE_BYTES));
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

export function clientStart(): ClientStart {
  const { secretKey, publicKey } = x25519.keygen();

  return { hello: { eph: b64url(publicKey) }, secret: secretKey };
}

export function clientFinish(hostPublicKey: string, hostId: string, start: ClientStart, welcome: Welcome): Channel | null {
  const peer = keyOf(welcome.eph);
  const host = keyOf(hostPublicKey);
  const signature = fromB64url(welcome.sig);
  const transcript = `${PROTOCOL}\n${hostId}\n${start.hello.eph}\n${welcome.eph}`;
  if (!peer || !host || !signature) {
    return null;
  }

  try {
    if (!ed25519.verify(signature, encoder.encode(transcript), host)) {
      return null;
    }

    const keys = hkdf(sha256, x25519.getSharedSecret(start.secret, peer), sha256(encoder.encode(transcript)), encoder.encode(PROTOCOL), KEY_BYTES * 2);

    return new Channel(keys.slice(0, KEY_BYTES), keys.slice(KEY_BYTES));
  } catch {
    return null;
  }
}
