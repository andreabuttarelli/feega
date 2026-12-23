import { describe, expect, it } from 'vitest';
import { readCode, signCode, type Scheme } from './signed-code';

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;
const SECRET = 'secret-one';
const KEYS: Scheme = { prefix: 'fks_', domain: 'feega-keys-send:', ttlMs: 10 * MINUTE };
const OTHER: Scheme = { prefix: 'fks_', domain: 'something-else:', ttlMs: 10 * MINUTE };

describe('a signed code', () => {
  it('gives back what it was made with until it expires', async () => {
    const code = await signCode(KEYS, { project: 'p1' }, SECRET, NOW);

    expect(await readCode(KEYS, code, SECRET, NOW + 9 * MINUTE)).toEqual({ project: 'p1', exp: NOW + 10 * MINUTE });
    expect(await readCode(KEYS, code, SECRET, NOW + 10 * MINUTE)).toBeNull();
  });

  it('starts with its prefix', async () => {
    expect(await signCode(KEYS, {}, SECRET, NOW)).toMatch(/^fks_/);
  });

  it('is refused when one character changed', async () => {
    const code = await signCode(KEYS, { project: 'p1' }, SECRET, NOW);
    const forged = `${code.slice(0, 6)}${code[6] === 'A' ? 'B' : 'A'}${code.slice(7)}`;

    expect(await readCode(KEYS, forged, SECRET, NOW)).toBeNull();
  });

  it('is refused with another secret, another domain or another prefix', async () => {
    const code = await signCode(KEYS, { project: 'p1' }, SECRET, NOW);

    expect(await readCode(KEYS, code, 'secret-two', NOW)).toBeNull();
    expect(await readCode(OTHER, code, SECRET, NOW)).toBeNull();
    expect(await readCode({ ...KEYS, prefix: 'fmc_' }, code, SECRET, NOW)).toBeNull();
  });

  it.each(['', 'fks_', 'fks_.', 'fks_a.b.c', 'not a code'])('is refused as "%s"', async (text) => {
    expect(await readCode(KEYS, text, SECRET, NOW)).toBeNull();
  });
});
