process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ env: {} as Record<string, string | undefined> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

import { HostAction, proofHeader } from '../../packages/share-protocol/src/host-proof';
import { fakeDb, type FakeDb } from '../../src/lib/server/cloud/testing/fake-db';
import { confirmPairing, Pairing, startPairing } from '../../src/lib/server/cloud/host-pairing';
import { issueHostToken, Link } from '../../src/lib/server/cloud/host-link';
import { revokeHost } from '../../src/lib/server/cloud/host-live';
import { Reply, type HostApi } from '../../npx/src/host/api';
import { hostFiles } from '../../npx/src/host/files';
import { keepLinked, LinkEnd } from '../../npx/src/host/link';
import { relayConnector } from '../../npx/src/host/relay-link';
import { BOOT_MS, HOUR_S, LOOPBACK, SECRET, WAIT_MS, bootRelay, cookieOf, get, listening, localApp, localEditor, replyWhere, sleep, until, type Relay } from './rig';

const ORG = 'org-1';
const HEARTBEAT_MS = 100;

describe('npx feega host against the real server functions and the real relay', () => {
  let relay: Relay;
  let app: Server;
  let editor: Server;
  let home: string;
  let db: FakeDb;
  let id: string;
  const said: string[] = [];
  const abort = new AbortController();
  let running: Promise<LinkEnd>;

  const api = (): HostApi => ({
    pair: async () => ({ refused: 'unused' }),
    revoke: async () => true,
    token: async (hostId, proof, body) => {
      const issued = await issueHostToken(db, { id: hostId, proof, ...body }, new Date());
      const replies: Record<Exclude<Link, Link.Token>, Reply> = { [Link.Refused]: Reply.Refused, [Link.Waiting]: Reply.Waiting, [Link.RemoteOff]: Reply.RemoteOff, [Link.Revoked]: Reply.Revoked, [Link.NotConfigured]: Reply.Unreachable };

      return issued.link === Link.Token ? { reply: Reply.Token, token: issued.token, origin: issued.origin } : { reply: replies[issued.link] };
    }
  });

  beforeAll(async () => {
    home = mkdtempSync(join(tmpdir(), 'feega-host-e2e-'));
    relay = await bootRelay();
    mocks.env.RELAY_SIGNING_SECRET = SECRET;
    mocks.env.RELAY_HTTP_URL = `http://${LOOPBACK}:${relay.port}`;
    mocks.env.SESSION_ORIGIN_TEMPLATE = `http://{sid}.localhost:${relay.port}`;
    app = localApp();
    editor = localEditor();
    const [appPort, editorPort] = await Promise.all([listening(app), listening(editor)]);

    db = fakeDb({ orgs_members: [{ org_id: ORG, user_id: 'ada', role: 'owner' }], hosts: [] });
    const files = hostFiles(home);
    const keys = await files.key();
    const started = await startPairing(db, { orgId: ORG, userId: 'ada', name: 'Studio Mac', publicKey: keys.publicKey, platform: 'linux', version: '0.9.0' }, new Date());
    if (started.pairing !== Pairing.Started) {
      throw new Error('pairing did not start');
    }
    id = started.id;

    running = keepLinked({
      id,
      privateKey: keys.privateKey,
      version: '0.9.0',
      platform: 'linux',
      heartbeatMs: HEARTBEAT_MS,
      signal: abort.signal,
      api: api(),
      say: (line) => said.push(line),
      now: Date.now,
      sleep,
      connect: relayConnector({ relay: `ws://${LOOPBACK}:${relay.port}/host`, web: 'http://web.test', editorUrl: `http://${LOOPBACK}:${editorPort}`, appUrl: `http://${LOOPBACK}:${appPort}`, root: home })
    });

    const code = String(db.tables.hosts[0].pairing_code);
    await sleep(HEARTBEAT_MS * 3);
    await confirmPairing(db, { orgId: ORG, userId: 'ada', code, remote: true }, new Date());
  }, BOOT_MS + WAIT_MS);

  afterAll(async () => {
    abort.abort();
    await running?.catch(() => undefined);
    relay?.stop();
    app?.close();
    editor?.close();
    rmSync(home, { recursive: true, force: true });
  });

  it('waits unpaired, then opens the room once the code is confirmed: a member reaches the app through the relay', async () => {
    expect(said.some((line) => line.includes('waiting for you to confirm'))).toBe(true);

    const cookie = await cookieOf(id, 'editor', 'ada', 'Ada');
    const page = await replyWhere(() => get(relay, id, '/hello', { cookie }), 200);

    expect(page.body).toBe('app:/hello');
    expect(said.some((line) => line.includes('connected'))).toBe(true);
  });

  it('refuses a host token request signed by another key', async () => {
    const stranger = await hostFiles(mkdtempSync(join(tmpdir(), 'feega-stranger-'))).key();
    const proof = await proofHeader(stranger.privateKey, id, HostAction.Token, Date.now());

    expect(await issueHostToken(db, { id, proof }, new Date())).toEqual({ link: Link.Refused });
  });

  it('closes the room and refuses the host for good when the host is revoked', async () => {
    const cookie = await cookieOf(id, 'editor', 'ada', 'Ada');

    expect(await revokeHost(db, { id, org_id: ORG })).toBe(true);

    expect(await running).toBe(LinkEnd.Revoked);
    const after = await get(relay, id, '/hello', { cookie });
    expect(after.status).not.toBe(200);
    expect(after.body).not.toBe('app:/hello');
    await until(() => (said.some((line) => line.includes('revoked')) ? true : undefined));
  });
});
