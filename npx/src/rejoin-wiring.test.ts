import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rejoinWiring } from './rejoin-wiring';

describe('the token that lets the machine wake a running host', () => {
  it('writes a fresh token only the machine user can read, and serves the route with it', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'rejoin-')), '.feega-rejoin');

    const route = rejoinWiring({ FEEGA_REJOIN_KEY_FILE: file }, async () => true);

    const token = readFileSync(file, 'utf8').trim();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(route).not.toBeNull();
  });

  it('makes a different token each time the host starts', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'rejoin-')), '.feega-rejoin');

    rejoinWiring({ FEEGA_REJOIN_KEY_FILE: file }, async () => true);
    const first = readFileSync(file, 'utf8');
    rejoinWiring({ FEEGA_REJOIN_KEY_FILE: file }, async () => true);

    expect(readFileSync(file, 'utf8')).not.toBe(first);
  });

  it('has no route on a computer, where no file is named', () => {
    expect(rejoinWiring({}, async () => true)).toBeNull();
  });
});
