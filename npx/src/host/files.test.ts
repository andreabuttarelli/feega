import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isHostPublicKey } from '../../../packages/share-protocol/src/host-proof';
import { hostFiles, type HostConfig } from './files';

let home: string;

const CONFIG: HostConfig = { id: 'abcdefghij', name: 'Studio Mac', web: 'https://oh.feega.app', relay: 'wss://relay.feega.link/host', roots: ['/work/web'], caps: { agents: true, terminal: false } };

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'feega-host-'));
});

afterEach(() => rmSync(home, { recursive: true, force: true }));

describe('the host key', () => {
  it('is made once, kept under ~/.feega readable only by its owner, and reused', async () => {
    const files = hostFiles(home);

    const first = await files.key();
    const second = await files.key();

    expect(isHostPublicKey(first.publicKey)).toBe(true);
    expect(second).toEqual(first);
    expect(statSync(join(home, '.feega', 'host-key.json')).mode & 0o777).toBe(0o600);
  });

  it('is deleted with the host', async () => {
    const files = hostFiles(home);
    const first = await files.key();

    await files.forget();

    expect((await files.key()).publicKey).not.toBe(first.publicKey);
    expect(await files.read()).toBeNull();
  });
});

describe('host.json', () => {
  it('starts empty, then keeps what was written', async () => {
    const files = hostFiles(home);

    expect(await files.read()).toBeNull();

    await files.write(CONFIG);

    expect(await files.read()).toEqual(CONFIG);
  });

  it('reads nothing from a file that is not a host config', async () => {
    const files = hostFiles(home);
    await files.write({ ...CONFIG, id: 42 } as never);

    expect(await files.read()).toBeNull();
  });
});
