import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RelayCommand, Run } from '../args';
import { Mint, OPERATOR_KEY_ENV } from '../../../packages/share-protocol/src/operator';
import { Audience, verifyToken } from '../../../packages/share-protocol/src/token';
import { isSid } from '../../../packages/share-protocol/src/sid';
import { Reply } from './api';
import { keyStore, operatorApi, operatorKeyOf, runRelayCommand } from './operator';

const RELAY = 'wss://my.relay:8443';
const HOST = 'abcdefghij';

let home: string;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'feega-operator-'));
});

afterEach(() => rmSync(home, { recursive: true, force: true }));

describe('the relay signing key of the operator', () => {
  it('is kept in a file only the operator can read', async () => {
    const store = keyStore(home);

    await store.write('k1');

    expect(await store.read()).toBe('k1');
    expect(statSync(join(home, '.feega', 'relay-key')).mode & 0o077).toBe(0);
  });

  it('comes from the environment first, then the file, else nowhere', async () => {
    const store = keyStore(home);
    expect(await operatorKeyOf({}, store)).toBeNull();

    await store.write('from-file');
    expect(await operatorKeyOf({}, store)).toBe('from-file');
    expect(await operatorKeyOf({ [OPERATOR_KEY_ENV]: 'from-env' }, store)).toBe('from-env');
  });
});

describe('a host that signs its own relay token', () => {
  it('answers a token the relay accepts, with the visitor origin of that relay', async () => {
    const api = operatorApi({ key: 'k1', relay: RELAY });

    const answer = await api.token(HOST, 'unused', { version: '1', platform: 'linux' });

    expect(answer.reply).toBe(Reply.Token);
    if (answer.reply !== Reply.Token) {
      return;
    }
    const verified = await verifyToken(answer.token, 'k1');
    expect(verified.ok && verified.claims).toMatchObject({ sid: HOST, role: 'host', aud: Audience.Host });
    expect(answer.origin).toBe(`https://${HOST}.my.relay:8443`);
  });

  it('has no account to pair with or revoke in', async () => {
    const api = operatorApi({ key: 'k1', relay: RELAY });

    expect(await api.pair('b', { name: 'n', publicKey: 'p', platform: 'x', version: '1' })).toEqual({ refused: 'self_hosted' });
    expect(await api.revoke('b', HOST)).toBe(false);
  });
});

function rig(args: Parameters<typeof runRelayCommand>[0]['args'], env: NodeJS.ProcessEnv = {}, localKey: string | null = null) {
  const said: string[] = [];
  const store = keyStore(home);

  return { said, store, run: () => runRelayCommand({ args, env, store, say: (line) => said.push(line), localHostKey: async () => localKey }) };
}

describe('npx feega relay', () => {
  it('makes the key once, keeps it, and prints it as the relay setting', async () => {
    const first = rig({ run: Run.Relay, command: RelayCommand.Key });
    expect(await first.run()).toBe(0);
    const key = await first.store.read();

    expect(key).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(first.said.join('\n')).toContain(`${OPERATOR_KEY_ENV}=${key}`);

    const again = rig({ run: Run.Relay, command: RelayCommand.Key });
    await again.run();

    expect(await again.store.read()).toBe(key);
  });

  it('refuses to mint without a key', async () => {
    const { run, said } = rig({ run: Run.Relay, command: RelayCommand.Token, kind: Mint.Host });

    expect(await run()).toBe(1);
    expect(said.join('\n')).toContain('npx feega relay key');
  });

  it('prints a host token, and the new host id when none was given', async () => {
    const { run, said } = rig({ run: Run.Relay, command: RelayCommand.Token, kind: Mint.Host }, { [OPERATOR_KEY_ENV]: 'k1' });

    expect(await run()).toBe(0);

    const id = said.find((line) => line.startsWith('host id '))?.slice('host id '.length) ?? '';
    const token = said.find((line) => line.split('.').length === 3) ?? '';
    expect(isSid(id)).toBe(true);
    expect((await verifyToken(token, 'k1')).ok).toBe(true);
  });

  it('puts the host key in the link, from --host-key or from this computer when it is that host', async () => {
    const given = rig({ run: Run.Relay, command: RelayCommand.Token, kind: Mint.Client, sid: HOST, relay: RELAY, hostKey: 'GIVEN' }, { [OPERATOR_KEY_ENV]: 'k1' }, 'LOCAL');
    await given.run();
    const local = rig({ run: Run.Relay, command: RelayCommand.Token, kind: Mint.Client, sid: HOST, relay: RELAY }, { [OPERATOR_KEY_ENV]: 'k1' }, 'LOCAL');
    await local.run();

    expect(given.said.join('\n')).toContain('#hk=GIVEN');
    expect(local.said.join('\n')).toContain('#hk=LOCAL');
  });

  it('prints a sign-in link for a client, which needs the host id and the relay', async () => {
    const missing = rig({ run: Run.Relay, command: RelayCommand.Token, kind: Mint.Client, sid: HOST }, { [OPERATOR_KEY_ENV]: 'k1' });
    expect(await missing.run()).toBe(1);

    const { run, said } = rig({ run: Run.Relay, command: RelayCommand.Token, kind: Mint.Client, sid: HOST, relay: RELAY, role: 'viewer', ttlS: 600 }, { [OPERATOR_KEY_ENV]: 'k1' });
    expect(await run()).toBe(0);

    const link = new URL(said.find((line) => line.startsWith('https://')) ?? '');
    expect(link.host).toBe(`${HOST}.my.relay:8443`);
    const verified = await verifyToken(link.searchParams.get('token') ?? '', 'k1');
    expect(verified.ok && verified.claims).toMatchObject({ sid: HOST, role: 'viewer', aud: Audience.Auth });
  });
});
