process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { cpSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { AdminOp, ADMIN_PATH, type AdminCommand } from '../../packages/share-protocol/src/admin';
import { CloseCode } from '../../packages/share-protocol/src/close';
import { HOST_VISIT_COOKIE } from '../../packages/share-protocol/src/visitor';
import { newSid } from '../../packages/share-protocol/src/sid';
import { Audience, signToken } from '../../packages/share-protocol/src/token';
import { editorServer, type EditorServer } from '../../inspect/src/host/editor-server';
import { memoryAccountStore } from '../../inspect/src/host/account';
import { memoryOnboardingStore } from '../../inspect/src/host/onboarding';
import type { Platform } from '../../inspect/src/host/platform';
import { inspectSession } from '../../inspect/src/host/session';
import { cloudShare } from '../../inspect/src/host/share/share-port-factory';
import { ShareState, SOCKET_PATH, ToHost, ToView, type HostMessage, type ViewMessage } from '../../inspect/src/messages';
import { BOOT_MS, HOUR_S, LOOPBACK, SECRET, WAIT_MS, bootRelay, get, nowS, sleep, token, type Relay } from './rig';

const FIXTURE = join(__dirname, '../../inspect/src/host/impact-fixtures/react');
const WEBVIEW = join(__dirname, '../../inspect/dist/webview');
const SHOTS = process.env.HOST_TEAM_SHOTS;
const CARD_TSX = 'src/components/Card.tsx';
const CARD_AT = `${CARD_TSX}:4:10`;
const NEW_TEXT = 'Edited by Ada';

type Client = { page: Page; context: BrowserContext };

type Inbox = { messages: ViewMessage[]; closes: number[] };

declare global {
  interface Window {
    __inbox: Inbox;
    __socket: WebSocket;
  }
}

describe('two org members attached to one host', () => {
  let relay: Relay;
  let editor: EditorServer;
  let browser: Browser;
  let root: string;
  let ada: Client;
  let bo: Client;
  const sid = newSid();
  const origin = () => `http://${sid}.localhost:${relay.port}`;
  const read = (file: string) => readFileSync(join(root, file), 'utf8');

  const admin = async (command: AdminCommand) => {
    const bearer = await signToken({ sid, role: 'host', sub: 'web', org: 'org-1', exp: nowS() + HOUR_S, aud: Audience.Admin }, SECRET);

    return fetch(`http://${LOOPBACK}:${relay.port}${ADMIN_PATH}`, { method: 'POST', headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' }, body: JSON.stringify(command) });
  };

  async function attach(userId: string, name: string, role: 'editor' | 'viewer'): Promise<Client> {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const ticket = await token(sid, role, userId, name, Audience.Auth);
    await page.goto(`${origin()}/__feega/auth?token=${ticket}&next=/`);
    await page.evaluate((path) => {
      window.__inbox = { messages: [], closes: [] };
      window.__socket = new WebSocket(`ws://${location.host}${path}`);
      window.__socket.onmessage = (event) => window.__inbox.messages.push(JSON.parse(String(event.data)));
      window.__socket.onclose = (event) => window.__inbox.closes.push(event.code);
    }, SOCKET_PATH);
    await page.waitForFunction(() => window.__socket.readyState === WebSocket.OPEN);

    return { page, context };
  }

  const say = (client: Client, message: HostMessage) => client.page.evaluate((m) => window.__socket.send(JSON.stringify(m)), message);
  const inbox = (client: Client) => client.page.evaluate(() => window.__inbox);
    const eventually = async <T>(read: () => Promise<T | undefined>): Promise<T> => {
    const deadline = Date.now() + WAIT_MS * 2;
    while (Date.now() < deadline) {
      const value = await read();
      if (value !== undefined) {
        return value;
      }
      await sleep(100);
    }
    throw new Error('timed out');
  };
  const shot = async (name: string, client: Client) => SHOTS && (mkdirSync(SHOTS, { recursive: true }), client.page.screenshot({ path: join(SHOTS, `${name}.png`) }));

  beforeAll(async () => {
    relay = await bootRelay();
    root = mkdtempSync(join(tmpdir(), 'feega-host-team-'));
    cpSync(FIXTURE, root, { recursive: true });
    editor = await editorServer(WEBVIEW, 0);
    const api = {
      startSession: async () => ({ id: sid, url: origin(), hostToken: await signToken({ sid, role: 'host', sub: 'owner', org: 'org-1', exp: nowS() + HOUR_S, aud: Audience.Host, perm: true, name: 'Olive' }, SECRET), expiresAt: new Date(Date.now() + HOUR_S * 1000).toISOString() }),
      closeSession: async () => ({ snapshotUploadUrl: '' }),
      setMember: async () => undefined,
      heartbeat: async () => ({ ok: true }),
      profileName: async () => 'Olive'
    };
    const { share } = cloudShare({ api: api as never, relayUrl: `ws://${LOOPBACK}:${relay.port}/host`, send: fetch, editorUrl: async () => editor.url });
    const platform = {
      version: '1',
      launcher: '',
      send: editor.transport.send,
      receive: editor.transport.receive,
      settings: () => ({}),
      stored: () => undefined,
      store: async () => undefined,
      log: () => undefined,
      account: memoryAccountStore(),
      onboarding: memoryOnboardingStore(),
      watchFiles: () => ({ dispose: () => undefined }),
      share
    } as unknown as Platform;
    const session = inspectSession(platform, root);
    expect(await session.share('Landing')).toEqual({ live: true });
    expect(ShareState.Live).toBe('live');

    browser = await chromium.launch();
    ada = await attach('ada', 'Ada', 'editor');
    bo = await attach('bo', 'Bo', 'viewer');
  }, BOOT_MS + WAIT_MS * 6);

  afterAll(async () => {
    await browser?.close();
    await editor?.close();
    relay?.stop();
  });

  it('shows each member to the other as a person in the real editor', async () => {
    await eventually(async () => ((await bo.page.locator('[data-testid=peer-avatar][aria-label*=Ada]').count()) > 0 ? true : undefined));
    await eventually(async () => ((await ada.page.locator('[data-testid=peer-avatar][aria-label*=Bo]').count()) > 0 ? true : undefined));
    await shot('both-attached-ada', ada);
    await shot('both-attached-bo', bo);
  });

  it('lands an edit by Ada in the source and shows Bo the change, the cursor and the selection', async () => {
    await say(ada, { kind: ToHost.Cursor, at: { x: 40, y: 50 } });
    await say(ada, { kind: ToHost.Selected, at: { file: CARD_TSX, line: 4, col: 10 } });
    await say(ada, { kind: ToHost.Edit, ask: { at: CARD_AT, prop: LiveProp.Text, value: NEW_TEXT } });

    await eventually(async () => (read(CARD_TSX).includes(NEW_TEXT) ? true : undefined));
    const peers = await eventually(async () => {
      const messages = (await inbox(bo)).messages;
      return [...messages].reverse().find((m) => m.kind === ToView.Peers && m.peers.some((p) => p.userId === 'ada' && p.selection && p.cursor));
    });
    expect(peers).toMatchObject({ peers: [{ userId: 'ada', name: 'Ada', cursor: { x: 40, y: 50 }, selection: CARD_AT }] });
    const edited = await eventually(async () => (await inbox(bo)).messages.find((m) => m.kind === ToView.Edited));
    expect(edited).toMatchObject({ ok: true, saved: { file: CARD_TSX, line: 4, col: 10 } });
    await shot('ada-edited-bo-sees', bo);
  });

  it('does not show Ada her own cursor', async () => {
    const own = (await inbox(ada)).messages.filter((m) => m.kind === ToView.Peers).every((m) => m.kind === ToView.Peers && m.peers.every((p) => p.userId !== 'ada'));

    expect(own).toBe(true);
  });

  it('keeps Bo, a viewer, from editing', async () => {
    const before = read(CARD_TSX);

    await say(bo, { kind: ToHost.Edit, ask: { at: CARD_AT, prop: LiveProp.Text, value: 'Bo was here' } });
    await sleep(800);

    expect(read(CARD_TSX)).toBe(before);
    expect(read(CARD_TSX)).not.toContain('Bo was here');
  });

  it('drops Bo live when the web app removes them, and leaves Ada attached', async () => {
    expect((await admin({ op: AdminOp.Kick, userId: 'bo' })).status).toBe(200);

    await eventually(async () => ((await inbox(bo)).closes.includes(CloseCode.Kicked) ? true : undefined));
    expect((await inbox(ada)).closes).toEqual([]);
    expect((await get(relay, sid, '/', { cookie: `${HOST_VISIT_COOKIE}=${await token(sid, 'viewer', 'bo', 'Bo')}` })).status).toBe(403);
    await eventually(async () => ((await ada.page.locator('[data-testid=peer-avatar][aria-label*=Bo]').count()) === 0 ? true : undefined));
    await shot('bo-revoked-ada', ada);
  });

  it('takes effect on Ada at once when an admin lowers her to viewer', async () => {
    expect((await admin({ op: AdminOp.Role, userId: 'ada', role: 'viewer' })).status).toBe(200);
    await sleep(500);
    const before = read(CARD_TSX);

    await say(ada, { kind: ToHost.Edit, ask: { at: CARD_AT, prop: LiveProp.Text, value: 'Too late' } });
    await sleep(800);

    expect(read(CARD_TSX)).toBe(before);
  });
});
