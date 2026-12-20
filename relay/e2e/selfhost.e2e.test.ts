process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Mint, OPERATOR_KEY_ENV } from '../../packages/share-protocol/src/operator';
import { newSid } from '../../packages/share-protocol/src/sid';
import { RelayCommand, Run } from '../../npx/src/args';
import { hostFiles } from '../../npx/src/host/files';
import { keepLinked } from '../../npx/src/host/link';
import { keyStore, operatorApi, runRelayCommand } from '../../npx/src/host/operator';
import { relayConnector } from '../../npx/src/host/relay-link';
import { BOOT_MS, HTTP_FOUND, HTTP_OK, LOOPBACK, SECRET, WAIT_MS, bootRelay, get, listening, localApp, localEditor, replyWhere, sleep, type Relay } from './rig';

const HTTP_UNAUTHORIZED = 401;
const HEARTBEAT_MS = 100;

const cookieFrom = (setCookie: string | string[] | undefined) => String(setCookie ?? '').split(';')[0];

async function mint(home: string, key: string, args: Parameters<typeof runRelayCommand>[0]['args']): Promise<string[]> {
  const said: string[] = [];
  await runRelayCommand({ args, env: { [OPERATOR_KEY_ENV]: key }, store: keyStore(home), say: (line) => said.push(line), localHostKey: async () => null });

  return said;
}

describe('a relay you run, with no account: tokens signed by your own key', () => {
  let relay: Relay;
  let app: Server;
  let editor: Server;
  let home: string;
  let running: Promise<unknown>;
  const abort = new AbortController();
  const sid = newSid();

  beforeAll(async () => {
    home = mkdtempSync(join(tmpdir(), 'feega-selfhost-e2e-'));
    relay = await bootRelay();
    app = localApp();
    editor = localEditor();
    const [appPort, editorPort] = await Promise.all([listening(app), listening(editor)]);
    const address = `ws://localhost:${relay.port}/host`;
    const keys = await hostFiles(home).key();

    running = keepLinked({
      id: sid,
      privateKey: keys.privateKey,
      version: '0.9.0',
      platform: 'linux',
      heartbeatMs: HEARTBEAT_MS,
      signal: abort.signal,
      api: operatorApi({ key: SECRET, relay: address }),
      say: () => undefined,
      now: Date.now,
      sleep,
      connect: relayConnector({ relay: `ws://${LOOPBACK}:${relay.port}/host`, web: `http://localhost:${relay.port}`, editorUrl: `http://${LOOPBACK}:${editorPort}`, appUrl: `http://${LOOPBACK}:${appPort}`, root: home })
    });
  }, BOOT_MS + WAIT_MS);

  afterAll(async () => {
    abort.abort();
    await running?.catch(() => undefined);
    relay?.stop();
    app?.close();
    editor?.close();
    rmSync(home, { recursive: true, force: true });
  });

  it('lets a person in with the link npx feega relay token prints, and reaches the host app', async () => {
    const said = await mint(home, SECRET, { run: Run.Relay, command: RelayCommand.Token, kind: Mint.Client, sid, relay: `ws://localhost:${relay.port}`, role: 'viewer', name: 'Ada' });
    const link = new URL(said.find((line) => line.startsWith('http')) ?? '');

    const signedIn = await get(relay, sid, `${link.pathname}${link.search}`);
    expect(signedIn.status).toBe(HTTP_FOUND);

    const cookie = cookieFrom(signedIn.headers['set-cookie']);
    const page = await replyWhere(() => get(relay, sid, '/hello', { cookie }), HTTP_OK);

    expect(page.body).toBe('app:/hello');
  });

  it('refuses a link signed with another key', async () => {
    const said = await mint(home, 'not-the-relay-key', { run: Run.Relay, command: RelayCommand.Token, kind: Mint.Client, sid, relay: `ws://localhost:${relay.port}` });
    const link = new URL(said.find((line) => line.startsWith('http')) ?? '');

    expect((await get(relay, sid, `${link.pathname}${link.search}`)).status).toBe(HTTP_UNAUTHORIZED);
  });
});
