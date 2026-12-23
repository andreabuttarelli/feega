import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { accountToken } from './account';
import { machineAccountStore, machineCredential } from './machine-credential';

const dirs: string[] = [];

function fileWith(content: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'feega-credential-'));
  dirs.push(dir);
  const file = join(dir, 'credential');
  writeFileSync(file, content);

  return file;
}

afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const NOW_S = 1_800_000_000;

describe('machineCredential', () => {
  it('gives the token while it is still valid', async () => {
    const file = fileWith(JSON.stringify({ token: 'fmc_abc.def', expires_at: NOW_S + 600 }));

    expect(await machineCredential({ FEEGA_MACHINE_CREDENTIAL: file }, () => NOW_S * 1000)()).toBe('fmc_abc.def');
  });

  it('gives nothing once it expired, so a stopped control plane cannot be used', async () => {
    const file = fileWith(JSON.stringify({ token: 'fmc_abc.def', expires_at: NOW_S - 1 }));

    expect(await machineCredential({ FEEGA_MACHINE_CREDENTIAL: file }, () => NOW_S * 1000)()).toBeNull();
  });

  it('gives nothing without the variable, the file or valid content', async () => {
    expect(await machineCredential({}, () => NOW_S * 1000)()).toBeNull();
    expect(await machineCredential({ FEEGA_MACHINE_CREDENTIAL: '/nowhere/credential' }, () => NOW_S * 1000)()).toBeNull();
    expect(await machineCredential({ FEEGA_MACHINE_CREDENTIAL: fileWith('not json') }, () => NOW_S * 1000)()).toBeNull();
  });

  it('reads the file again each time, so a refresh is seen at once', async () => {
    const file = fileWith(JSON.stringify({ token: 'fmc_one', expires_at: NOW_S + 600 }));
    const read = machineCredential({ FEEGA_MACHINE_CREDENTIAL: file }, () => NOW_S * 1000);
    await read();
    writeFileSync(file, JSON.stringify({ token: 'fmc_two', expires_at: NOW_S + 600 }));

    expect(await read()).toBe('fmc_two');
  });
});

describe('machineAccountStore', () => {
  it('gives the Feega provider an account from the credential, with no login', async () => {
    const file = fileWith(JSON.stringify({ token: 'fmc_abc.def', expires_at: NOW_S + 600 }));
    const store = machineAccountStore({ FEEGA_MACHINE_CREDENTIAL: file }, () => NOW_S * 1000);

    expect(await accountToken(store, NOW_S)).toBe('fmc_abc.def');
  });

  it('has no account once the credential expired, and never writes one', async () => {
    const file = fileWith(JSON.stringify({ token: 'fmc_abc.def', expires_at: NOW_S - 1 }));
    const store = machineAccountStore({ FEEGA_MACHINE_CREDENTIAL: file }, () => NOW_S * 1000);

    expect(await store.read()).toBeNull();
    await store.write({ access_token: 'x', refresh_token: 'y', expires_at: 1, user: { id: 'u', email: 'e' } });
    expect(await store.read()).toBeNull();
  });
});
