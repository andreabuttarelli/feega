import { describe, expect, it } from 'vitest';
import { Reassembler, splitMessage } from './p2p-wire';

const bytes = (length: number, fill = 1) => new Uint8Array(length).fill(fill);

describe('splitMessage', () => {
  it('keeps a small message whole, behind a one byte header', () => {
    const parts = splitMessage(bytes(10), 100);

    expect(parts).toHaveLength(1);
    expect(parts[0].length).toBe(11);
  });

  it('cuts a message into parts no larger than the limit, header included', () => {
    const parts = splitMessage(bytes(250), 100);

    expect(parts.map((part) => part.length)).toEqual([100, 100, 53]);
  });

  it('sends an empty message as one part', () => {
    expect(splitMessage(new Uint8Array(), 100)).toHaveLength(1);
  });
});

describe('Reassembler', () => {
  it('hands back a message once its last part arrives', () => {
    const reassembler = new Reassembler(1000);
    const original = Uint8Array.from({ length: 250 }, (_, at) => at % 251);
    const results = splitMessage(original, 100).map((part) => reassembler.push(part));

    expect(results.slice(0, -1)).toEqual([null, null]);
    expect(results.at(-1)).toEqual(original);
  });

  it('keeps messages apart', () => {
    const reassembler = new Reassembler(1000);

    expect(reassembler.push(splitMessage(bytes(5, 7), 100)[0])).toEqual(bytes(5, 7));
    expect(reassembler.push(splitMessage(bytes(5, 8), 100)[0])).toEqual(bytes(5, 8));
  });

  it('refuses a message that grows past the cap', () => {
    const reassembler = new Reassembler(150);
    const parts = splitMessage(bytes(400), 100);

    expect(reassembler.push(parts[0])).toBeNull();
    expect(() => parts.slice(1).forEach((part) => reassembler.push(part))).toThrow('message too large');
  });

  it('refuses a part with an unknown header and an empty part', () => {
    const reassembler = new Reassembler(1000);

    expect(() => reassembler.push(Uint8Array.of(9, 1, 2))).toThrow('bad part');
    expect(() => reassembler.push(new Uint8Array())).toThrow('bad part');
  });
});
