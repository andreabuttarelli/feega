import { describe, expect, it } from 'vitest';
import { COUNTER_BYTES, Channel, MESSAGE_LIMIT, SEALED_OVERHEAD_BYTES, SEALED_PREFIX, Side, fromB64url } from './seal';
import { sealCrypto } from './seal-crypto';

const SECRET_TEXT = 'rename the hero to SECRET-MARKER-42';
const KEY_BYTES = 32;
const LOW_LIMIT = 3n;
const MANY = 1000;

function pair(limit?: bigint) {
  const toHost = sealCrypto.randomBytes(KEY_BYTES);
  const toClient = sealCrypto.randomBytes(KEY_BYTES);

  return { phone: new Channel(Side.Client, toHost, toClient, limit), host: new Channel(Side.Host, toClient, toHost, limit) };
}

const counterOf = (wire: string): bigint => new DataView(fromB64url(wire.slice(SEALED_PREFIX.length))!.buffer).getBigUint64(0);

const changeAt = (wire: string, index: number): string => {
  const bytes = fromB64url(wire.slice(SEALED_PREFIX.length))!;
  bytes[index] ^= 1;

  return `${SEALED_PREFIX}${btoa(String.fromCharCode(...bytes)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}`;
};

describe('the phone channel, protocol 2', () => {
  it('names itself s2 on the wire', () => {
    expect(SEALED_PREFIX).toBe('s2.');
  });

  it('carries text both ways and shows nothing readable', () => {
    const { phone, host } = pair();
    const wire = phone.sealText(SECRET_TEXT)!;

    expect(wire.startsWith(SEALED_PREFIX)).toBe(true);
    expect(wire).not.toContain('SECRET');
    expect(host.openText(wire)).toBe(SECRET_TEXT);
    expect(phone.openText(host.sealText('ok, done')!)).toBe('ok, done');
  });

  it('carries a message as large as a whole chat history', () => {
    const { phone, host } = pair();
    const history = 'x'.repeat(400_000);

    expect(host.openText(phone.sealText(history)!)).toBe(history);
  });

  it('adds only the counter and the tag to a message', () => {
    const { phone } = pair();
    const wire = phone.sealText('four')!;

    expect(fromB64url(wire.slice(SEALED_PREFIX.length))!.length).toBe(4 + SEALED_OVERHEAD_BYTES);
    expect(SEALED_OVERHEAD_BYTES).toBe(COUNTER_BYTES + 16);
  });

  it('never uses a counter twice and always counts up', () => {
    const { phone } = pair();
    const counters = Array.from({ length: MANY }, () => counterOf(phone.sealText('same')!));

    expect(counters).toEqual(Array.from({ length: MANY }, (_, index) => BigInt(index + 1)));
  });

  it('seals the same text differently each time', () => {
    const { phone } = pair();

    expect(phone.sealText('same')).not.toBe(phone.sealText('same'));
  });

  it('drops a message changed in its counter, its body or its tag', () => {
    const { phone, host } = pair();
    const wire = phone.sealText('one')!;
    const last = COUNTER_BYTES + 'one'.length + 15;

    expect(host.openText(changeAt(wire, 0))).toBeNull();
    expect(host.openText(changeAt(wire, COUNTER_BYTES))).toBeNull();
    expect(host.openText(changeAt(wire, last))).toBeNull();
    expect(host.openText(wire)).toBe('one');
  });

  it('drops a replayed message', () => {
    const { phone, host } = pair();
    const wire = phone.sealText('one')!;

    expect(host.openText(wire)).toBe('one');
    expect(host.openText(wire)).toBeNull();
  });

  it('drops a message that arrives after a later one', () => {
    const { phone, host } = pair();
    const first = phone.sealText('first')!;
    const second = phone.sealText('second')!;

    expect(host.openText(second)).toBe('second');
    expect(host.openText(first)).toBeNull();
  });

  it('drops a message sent back to its sender or to the wrong side', () => {
    const { phone, host } = pair();

    expect(phone.openText(phone.sealText('echo')!)).toBeNull();
    expect(host.openText(host.sealText('echo')!)).toBeNull();
  });

  it('drops a message of protocol 1', () => {
    const { phone, host } = pair();

    expect(host.openText(phone.sealText('one')!.replace(SEALED_PREFIX, 's1.'))).toBeNull();
  });

  it('keeps two sessions apart', () => {
    const a = pair();
    const b = pair();

    expect(b.host.openText(a.phone.sealText('for a')!)).toBeNull();
  });

  it('ignores text that is not a sealed message', () => {
    const { host } = pair();

    expect(host.openText('{"kind":"edit"}')).toBeNull();
    expect(host.openText('s2.not-base64-%%%')).toBeNull();
    expect(host.openText('s2.')).toBeNull();
    expect(host.openText('s2.AAAA')).toBeNull();
  });

  it('stops sealing before a counter could be used twice', () => {
    const { phone, host } = pair(LOW_LIMIT);
    const wires = Array.from({ length: Number(LOW_LIMIT) }, (_, index) => phone.sealText(`m${index}`)!);

    expect(phone.sealText('one too many')).toBeNull();
    expect(wires.map((wire) => host.openText(wire))).toEqual(['m0', 'm1', 'm2']);
  });

  it('refuses a counter past the limit', () => {
    const toHost = sealCrypto.randomBytes(KEY_BYTES);
    const toClient = sealCrypto.randomBytes(KEY_BYTES);
    const sender = new Channel(Side.Client, toHost, toClient, LOW_LIMIT + 1n);
    const receiver = new Channel(Side.Host, toClient, toHost, LOW_LIMIT);
    const wires = Array.from({ length: Number(LOW_LIMIT) + 1 }, (_, index) => sender.sealText(`m${index}`)!);

    expect(wires.slice(0, -1).map((wire) => receiver.openText(wire))).toEqual(['m0', 'm1', 'm2']);
    expect(receiver.openText(wires.at(-1)!)).toBeNull();
  });

  it('limits a direction to far fewer messages than a 96 bit nonce holds', () => {
    expect(MESSAGE_LIMIT).toBeLessThan(2n ** 64n);
  });
});
