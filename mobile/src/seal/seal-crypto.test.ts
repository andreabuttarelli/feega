import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sealCrypto } from './seal-crypto';
import { allVectors } from './vector-suite';

const SEAL_DIR = __dirname;
const SRC_DIR = join(__dirname, '..');
const PORT_IMPLEMENTATION = 'seal-crypto.ts';
const NATIVE_IMPLEMENTATION = 'seal-crypto.ios.ts';

const sourcesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sourcesIn(full);
    }

    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });

describe('the seal crypto port, web and test implementation', () => {
  allVectors(sealCrypto).forEach((check) => it(check.name, () => expect(check.ok).toBe(true)));
});

describe('where the crypto lives', () => {
  it('has noble only in the web and test implementation of the port', () => {
    const importers = sourcesIn(SRC_DIR).filter((file) => readFileSync(file, 'utf8').includes('@noble'));

    expect(importers.map((file) => file.slice(SRC_DIR.length + 1))).toEqual([`seal/${PORT_IMPLEMENTATION}`]);
  });

  it('has an iOS implementation that goes to the operating system and imports no noble', () => {
    const native = readFileSync(join(SEAL_DIR, NATIVE_IMPLEMENTATION), 'utf8');

    expect(native).toContain('modules/feega-seal');
    expect(native).not.toContain('noble');
  });
});
