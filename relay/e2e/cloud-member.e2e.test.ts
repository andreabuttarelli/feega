import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { LiveProp } from '@feega/live-edit/live-fields';
import { newSid } from '../../packages/share-protocol/src/sid';
import { editorServer, type EditorServer } from '../../inspect/src/host/editor-server';
import { memoryAccountStore } from '../../inspect/src/host/account';
import { memoryOnboardingStore } from '../../inspect/src/host/onboarding';
import type { Platform } from '../../inspect/src/host/platform';
import { inspectSession } from '../../inspect/src/host/session';
import { cloudShare } from '../../inspect/src/host/share/share-port-factory';
import { Place } from '../../inspect/src/host/share/standing';
import { Approver, Gate, SOCKET_PATH, ShareState, ToHost, ToView, type EditAsk, type HostMessage, type ViewMessage } from '../../inspect/src/messages';
import { BOOT_MS, HOUR_S, LOOPBACK, TICKET_TTL_S, WAIT_MS, bootRelay, cookieOf, hostTicket, openVisitor, sleep, token, until, type Relay, type Visitor } from './rig';

const FIXTURE = join(__dirname, '../../inspect/src/host/impact-fixtures/react');
const CARD_CSS = 'src/components/Card.module.css';
const BUTTON_CSS = 'src/components/Button.module.css';
const HERO_CSS = 'src/components/Hero.css';

const colour = (at: string): EditAsk => ({ at, prop: LiveProp.Color, value: 'blue', css: { color: 'blue' } });
const card = colour('src/components/Card.tsx:4:10');
const button = colour('src/components/Button.tsx:4:10');
const hero = colour('src/components/Hero.tsx:4:10');

const send = (visitor: Visitor, message: HostMessage) => visitor.socket.send(JSON.stringify(message));
const heard = (visitor: Visitor): ViewMessage[] => visitor.inbox.map((text) => JSON.parse(text) as ViewMessage);
const lastHistory = (visitor: Visitor) => [...heard(visitor)].reverse().find((m) => m.kind === ToView.History) as Extract<ViewMessage, { kind: ToView.History }> | undefined;

describe('two members of a Cloud machine editing through the real relay and the real session', () => {
  let relay: Relay;
  let editor: EditorServer;
  let root: string;
  let panel: Visitor;
  let ada: Visitor;
  let bo: Visitor;
  const sid = newSid();
  const read = (file: string) => readFileSync(join(root, file), 'utf8');

  beforeAll(async () => {
    relay = await bootRelay();
    root = mkdtempSync(join(tmpdir(), 'feega-collab-e2e-'));
    cpSync(FIXTURE, root, { recursive: true });
    editor = await editorServer(root, 0, undefined, null, undefined, undefined, Place.CloudMachine);
    const api = {
      startSession: async () => ({ id: sid, url: `http://${sid}.localhost:${relay.port}`, hostToken: await token(sid, 'host', 'host-1', 'Host'), expiresAt: new Date(Date.now() + HOUR_S * 1000).toISOString() }),
      hostTicket: async () => ({ ticket: await hostTicket(sid), expiresIn: TICKET_TTL_S }),
      closeSession: async () => ({ snapshotUploadUrl: '' }),
      setMember: async () => undefined,
      heartbeat: async () => ({ ok: true }),
      profileName: async () => 'Host'
    };
    const { share } = cloudShare({ api: api as never, relayUrl: `ws://${LOOPBACK}:${relay.port}/host`, send: fetch, editorUrl: async () => editor.url, place: Place.CloudMachine });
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
    inspectSession(platform, root);

    const port = new URL(editor.url).port;
    const socket = new WebSocket(`ws://${LOOPBACK}:${port}${SOCKET_PATH}`, { headers: { origin: `http://${LOOPBACK}:${port}` } });
    panel = { socket, inbox: [] };
    socket.on('message', (data) => panel.inbox.push(String(data)));
    await new Promise<void>((resolve) => socket.on('open', () => resolve()));
    send(panel, { kind: ToHost.ShareStart, name: 'Landing' });
    await until(() => heard(panel).find((m) => m.kind === ToView.Share && m.state === ShareState.Live));

    ada = await openVisitor(relay, sid, SOCKET_PATH, await cookieOf(sid, 'editor', 'ada', 'Ada'));
    bo = await openVisitor(relay, sid, SOCKET_PATH, await cookieOf(sid, 'editor', 'bo', 'Bo'));
  }, BOOT_MS + WAIT_MS * 3);

  afterAll(async () => {
    [panel, ada, bo].forEach((visitor) => visitor?.socket.terminate());
    await editor?.close();
    relay?.stop();
  });

  it('asks the member about their own colour edit and writes nothing until they answer', async () => {
    await sleep((TICKET_TTL_S + 1) * 1000);
    const before = read(HERO_CSS);

    send(ada, { kind: ToHost.Edit, ask: hero });

    const question = await until(() => heard(ada).find((m) => m.kind === ToView.Preview));
    expect(question).toMatchObject({ by: { userId: 'ada', approver: Approver.Self }, files: [{ path: HERO_CSS }] });
    await sleep(500);
    expect(heard(bo).some((m) => m.kind === ToView.Preview || (m.kind === ToView.Status && /Waiting/.test(m.text)))).toBe(false);
    expect(read(HERO_CSS)).toBe(before);
  });

  it('lands the edit in the source when the member answers, credited to them', async () => {
    send(ada, { kind: ToHost.Edit, ask: hero, gate: Gate.Apply });

    await until(() => (read(HERO_CSS).includes('color: blue') ? true : undefined));
    const history = await until(() => (lastHistory(panel)?.changes[0]?.at === hero.at ? lastHistory(panel) : undefined));
    expect(history?.changes[0]).toMatchObject({ at: hero.at, by: 'Ada' });
  });

  it('never lets another member answer for them', async () => {
    const other = { ...hero, value: 'green', css: { color: 'green' } };
    send(ada, { kind: ToHost.Edit, ask: other });
    await until(() => heard(ada).filter((m) => m.kind === ToView.Preview).length >= 2);

    send(bo, { kind: ToHost.Edit, ask: other, gate: Gate.Apply });
    await sleep(800);

    expect(read(HERO_CSS)).not.toContain('green');
  });

  it('applies at once a member edit that stays on one element', async () => {
    send(bo, { kind: ToHost.Edit, ask: card });

    await until(() => (read(CARD_CSS).includes('color: blue') ? true : undefined));
  });
});
