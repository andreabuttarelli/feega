import { quiet } from './quiet';
import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { Scope } from '@feega/live-edit/scoped-rule';
import { Approver, Gate, ShareState, ToHost, ToView, type Authored, type EditAsk, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';
import type { Present } from '../../../packages/share-protocol/src/frame';
import type { ShareHooks } from './share/share-port-factory';

const FIXTURE = join(__dirname, 'impact-fixtures/react');
const ADA = { userId: 'ada', name: 'Ada' };
const BO = { userId: 'bo', name: 'Bo' };
const MEMBER_ADA = { ...ADA, approver: Approver.Self };
const MEMBER_BO = { ...BO, approver: Approver.Self };

function setup(live = false, startFails = '', failTimes = Infinity) {
  let failed = 0;
  const root = mkdtempSync(join(tmpdir(), 'feega-collab-'));
  cpSync(FIXTURE, root, { recursive: true });
  const sent: ViewMessage[] = [];
  let deliver: (m: HostMessage) => unknown = () => undefined;
  let present: (visitors: Present[]) => void = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void sent.push(m),
    receive: (cb: (m: HostMessage) => unknown) => (deliver = cb),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    watchFiles: () => ({ dispose: () => undefined }),
    share: live ? { editorUrl: async () => 'http://127.0.0.1:1/', control: (hooks: ShareHooks) => ((present = hooks.onPresence), { start: async () => (startFails && failed < failTimes && ++failed ? Promise.reject(new Error(startFails)) : { id: 's', url: 'https://x.test', expiresAt: '2026-11-25T00:00:00Z' }), stop: async () => undefined, kick: () => undefined, setRole: async () => undefined, plan: async () => ({ shareOrg: false }) }) } : undefined
  } as unknown as Platform;
  const session = inspectSession(platform, root);
  const text = (file: string) => readFileSync(join(root, file), 'utf8');
  const history = () => [...sent].reverse().find((m) => m.kind === ToView.History) as Extract<ViewMessage, { kind: ToView.History }>;
  return { sent, text, history, session, failures: () => failed, send: async (m: Authored) => ((await deliver(m)), await quiet(sent)), present: (visitors: Present[]) => present(visitors) };
}

const colour = (at: string): EditAsk => ({ at, prop: LiveProp.Color, value: 'blue', css: { color: 'blue' } });
const card = colour('src/components/Card.tsx:4:10');
const button = colour('src/components/Button.tsx:4:10');
const hero = colour('src/components/Hero.tsx:4:10');

describe('guest edits in the host session', () => {
  it('applies concurrent guest edits on different elements, both reach the source', async () => {
    const { send, text } = setup();

    await Promise.all([send({ kind: ToHost.Edit, ask: card, by: ADA }), send({ kind: ToHost.Edit, ask: button, by: BO })]);

    expect(text('src/components/Card.module.css')).toContain('color: blue');
    expect(text('src/components/Button.module.css')).toContain('color: blue');
  });

  it('lists each guest edit with the name of its author, oldest last', async () => {
    const { send, history } = setup();

    await Promise.all([send({ kind: ToHost.Edit, ask: card, by: ADA }), send({ kind: ToHost.Edit, ask: button, by: BO })]);

    expect(history().changes.map((c) => [c.at, c.by])).toEqual([
      ['src/components/Button.tsx:4:10', 'Bo'],
      ['src/components/Card.tsx:4:10', 'Ada']
    ]);
  });

  it('leaves the host own edits without an author', async () => {
    const { send, history } = setup();

    await send({ kind: ToHost.Edit, ask: card });

    expect(history().changes[0].by).toBeUndefined();
  });

  it('holds a guest edit of unknown impact for the host and names the guest', async () => {
    const { send, sent, text } = setup();
    const before = text('src/components/Hero.css');

    await send({ kind: ToHost.Edit, ask: hero, by: ADA });

    expect(text('src/components/Hero.css')).toBe(before);
    expect(sent.find((m) => m.kind === ToView.Preview)).toMatchObject({ by: ADA });
  });

  it('attributes the approved edit to the guest, though the host applies it', async () => {
    const { send, text, history } = setup();
    await send({ kind: ToHost.Edit, ask: hero, by: ADA });

    await send({ kind: ToHost.Edit, ask: hero, gate: Gate.Apply });

    expect(text('src/components/Hero.css')).toContain('color: blue');
    expect(history().changes[0].by).toBe('Ada');
  });

  it('never lets a guest approve their own edit', async () => {
    const { send, text } = setup();
    const before = text('src/components/Hero.css');

    await send({ kind: ToHost.Edit, ask: hero, gate: Gate.Apply, by: ADA });

    expect(text('src/components/Hero.css')).toBe(before);
  });

  it('asks a Cloud member about their own edit of unknown impact and writes nothing yet', async () => {
    const { send, sent, text } = setup();
    const before = text('src/components/Hero.css');

    await send({ kind: ToHost.Edit, ask: hero, by: MEMBER_ADA });

    expect(text('src/components/Hero.css')).toBe(before);
    expect(sent.find((m) => m.kind === ToView.Preview)).toMatchObject({ by: MEMBER_ADA });
  });

  it('lets a Cloud member approve their own question, and lists the edit under their name', async () => {
    const { send, text, history } = setup();
    await send({ kind: ToHost.Edit, ask: hero, by: MEMBER_ADA });

    await send({ kind: ToHost.Edit, ask: hero, gate: Gate.Apply, by: MEMBER_ADA });

    expect(text('src/components/Hero.css')).toContain('color: blue');
    expect(history().changes[0].by).toBe('Ada');
  });

  it('lets a Cloud member answer the question with another scope than the one asked', async () => {
    const { send, text } = setup();
    await send({ kind: ToHost.Edit, ask: hero, by: MEMBER_ADA });

    await send({ kind: ToHost.Edit, ask: { ...hero, scope: Scope.Class }, gate: Gate.Apply, by: MEMBER_ADA });

    expect(text('src/components/Hero.css')).toContain('color: blue');
  });

  it('ties a guest question to the exact scope: the host answering another scope is not attributed to the guest', async () => {
    const { send, history } = setup();
    await send({ kind: ToHost.Edit, ask: hero, by: ADA });

    await send({ kind: ToHost.Edit, ask: { ...hero, scope: Scope.Class }, gate: Gate.Apply });

    expect(history().changes[0].by).toBeUndefined();
  });

  it('never lets a guest widen the scope of a question the host has answered', async () => {
    const { send, text } = setup();
    const only = { ...hero, scope: Scope.Element };
    await send({ kind: ToHost.Edit, ask: only, by: ADA });
    await send({ kind: ToHost.Edit, ask: only, gate: Gate.Apply });
    const before = text('src/components/Hero.css');

    await send({ kind: ToHost.Edit, ask: { ...hero, scope: Scope.Class }, gate: Gate.Apply, by: ADA });

    expect(text('src/components/Hero.css')).toBe(before);
  });

  it('never lets a member answer the question of another member with another scope', async () => {
    const { send, text } = setup();
    await send({ kind: ToHost.Edit, ask: { ...hero, scope: Scope.Element }, by: MEMBER_ADA });
    const before = text('src/components/Hero.css');

    await send({ kind: ToHost.Edit, ask: { ...hero, scope: Scope.Class }, gate: Gate.Apply, by: MEMBER_BO });

    expect(text('src/components/Hero.css')).toBe(before);
  });

  it('never lets a member approve the question of another member', async () => {
    const { send, text } = setup();
    await send({ kind: ToHost.Edit, ask: hero, by: MEMBER_ADA });
    const before = text('src/components/Hero.css');

    await send({ kind: ToHost.Edit, ask: hero, gate: Gate.Apply, by: MEMBER_BO });

    expect(text('src/components/Hero.css')).toBe(before);
  });

  it('keeps the question of each member apart when both ask the same thing', async () => {
    const { send, sent, text } = setup();
    await send({ kind: ToHost.Edit, ask: hero, by: MEMBER_ADA });
    await send({ kind: ToHost.Edit, ask: hero, by: MEMBER_BO });

    await send({ kind: ToHost.Edit, ask: hero, gate: Gate.Apply, by: MEMBER_ADA });

    expect(sent.filter((m) => m.kind === ToView.Preview).map((m) => (m as { by?: { userId: string } }).by?.userId)).toEqual(['ada', 'bo']);
    expect(text('src/components/Hero.css')).toContain('color: blue');
    await send({ kind: ToHost.Edit, ask: hero, gate: Gate.Apply, by: MEMBER_BO });
    expect(sent.filter((m) => m.kind === ToView.Edited).length).toBeGreaterThanOrEqual(2);
  });

  it('applies at once a member edit that stays local', async () => {
    const { send, sent, text } = setup();

    await send({ kind: ToHost.Edit, ask: card, by: MEMBER_ADA });

    expect(text('src/components/Card.module.css')).toContain('color: blue');
    expect(sent.some((m) => m.kind === ToView.Preview)).toBe(false);
  });

  it('lets a Cloud member undo and redo an edit they approved', async () => {
    const { send, text } = setup();
    const before = text('src/components/Hero.css');
    await send({ kind: ToHost.Edit, ask: hero, by: MEMBER_ADA });
    await send({ kind: ToHost.Edit, ask: hero, gate: Gate.Apply, by: MEMBER_ADA });

    await send({ kind: ToHost.Undo, by: MEMBER_ADA });
    expect(text('src/components/Hero.css')).toBe(before);

    await send({ kind: ToHost.Redo, by: MEMBER_ADA });
    expect(text('src/components/Hero.css')).toContain('color: blue');
  });

  it('lets the host undo a guest edit from the list', async () => {
    const { send, text, history } = setup();
    const before = text('src/components/Card.module.css');
    await send({ kind: ToHost.Edit, ask: card, by: ADA });

    await send({ kind: ToHost.Revert, id: history().changes[0].id });

    expect(text('src/components/Card.module.css')).toBe(before);
    expect(history().changes).toEqual([]);
  });

  it('goes live on its own when the host process is told to share, with nobody clicking Share', async () => {
    const { session, sent } = setup(true);

    expect(await session.share('shop')).toEqual({ live: true });

    expect(sent.filter((m) => m.kind === ToView.Share).at(-1)).toMatchObject({ state: ShareState.Live, url: 'https://x.test' });
  });

  it('says why when the relay refuses the share, so the log of the host can be read', async () => {
    const { session } = setup(true, 'relay closed the session (410)');

    expect(await session.share('shop')).toEqual({ live: false, reason: 'relay closed the session (410)' });
  });

  it('tries the share again when the relay is not ready yet, as right after a wake', async () => {
    const { session, failures } = setup(true, 'relay not ready', 2);

    expect(await session.share('shop', { attempts: 3, delayMs: 0 })).toEqual({ live: true });
    expect(failures()).toBe(2);
  });

  it('gives up after the attempts and says why', async () => {
    const { session } = setup(true, 'relay not ready');

    expect(await session.share('shop', { attempts: 2, delayMs: 0 })).toEqual({ live: false, reason: 'relay not ready' });
  });

  it('shows the host selection and pointer to the guests while live', async () => {
    const { send, sent } = setup(true);
    await send({ kind: ToHost.ShareStart, name: 'x', visibility: 'link' });

    await send({ kind: ToHost.Selected, at: { file: 'a.tsx', line: 1, col: 2 } });
    await send({ kind: ToHost.Cursor, at: { x: 3, y: 4 } });

    expect(sent.filter((m) => m.kind === ToView.Peers).at(-1)).toMatchObject({ peers: [{ userId: 'host', selection: 'a.tsx:1:2', cursor: { x: 3, y: 4 } }] });
  });

  it('shows the host view to the guests while live', async () => {
    const { send, sent } = setup(true);
    await send({ kind: ToHost.ShareStart, name: 'x', visibility: 'link' });

    await send({ kind: ToHost.View, at: { route: '/about', kind: 'page' } as never });

    expect(sent.filter((m) => m.kind === ToView.Peers).at(-1)).toMatchObject({ peers: [{ userId: 'host', view: { route: '/about', kind: 'page' } }] });
  });

  it('shows a guest selection and pointer as theirs and leaves the host alone', async () => {
    const { send, sent, present } = setup(true);
    await send({ kind: ToHost.ShareStart, name: 'x', visibility: 'link' });
    present([{ userId: 'ada', name: 'Ada', role: 'editor' }]);

    await send({ kind: ToHost.Selected, at: { file: 'a.tsx', line: 1, col: 2 }, by: ADA });
    await send({ kind: ToHost.Cursor, at: { x: 3, y: 4 }, by: ADA });

    expect(sent.filter((m) => m.kind === ToView.Peers).at(-1)).toMatchObject({ peers: [{ userId: 'ada', name: 'Ada', selection: 'a.tsx:1:2', cursor: { x: 3, y: 4 } }] });
  });

  it('keeps the host own selection when a guest selects something else', async () => {
    const { send, sent, present } = setup(true);
    await send({ kind: ToHost.ShareStart, name: 'x', visibility: 'link' });
    present([{ userId: 'ada', name: 'Ada', role: 'editor' }]);
    await send({ kind: ToHost.Selected, at: { file: 'host.tsx', line: 1, col: 1 } });

    await send({ kind: ToHost.Selected, at: { file: 'a.tsx', line: 1, col: 2 }, by: ADA });

    const peers = (sent.filter((m) => m.kind === ToView.Peers).at(-1) as Extract<ViewMessage, { kind: ToView.Peers }>).peers;
    expect(peers.map((peer) => [peer.userId, peer.selection])).toEqual([
      ['ada', 'a.tsx:1:2'],
      ['host', 'host.tsx:1:1']
    ]);
  });
});

describe('an edit to a value the source already holds', () => {
  const edited = (sent: ViewMessage[]) => sent.filter((m): m is Extract<ViewMessage, { kind: ToView.Edited }> => m.kind === ToView.Edited);
  const settled = async (send: (m: Authored) => Promise<unknown>, by?: Authored['by']) => {
    await send({ kind: ToHost.Edit, ask: hero, by });
    await send({ kind: ToHost.Edit, ask: hero, gate: Gate.Apply, by });
  };

  it.each([
    ['a person', undefined],
    ['a Cloud member', MEMBER_ADA]
  ])('is silent for %s: no refusal, no new history entry, source untouched', async (_who, by) => {
    const { send, sent, text, history } = setup();
    await settled(send, by);
    const kept = text('src/components/Hero.css');
    const count = history().changes.length;
    sent.length = 0;

    await send({ kind: ToHost.Edit, ask: hero, gate: Gate.Apply, by });
    await send({ kind: ToHost.Edit, ask: hero, by });

    expect(edited(sent).filter((m) => !m.ok)).toEqual([]);
    expect(edited(sent).every((m) => m.change === undefined && m.saved === undefined)).toBe(true);
    expect(sent.filter((m) => m.kind === ToView.History && m.changes.length > count)).toEqual([]);
    expect(text('src/components/Hero.css')).toBe(kept);
  });

  it('tells an agent the value is already set', async () => {
    const { send, session } = setup();
    await settled(send);

    expect(await session.edit(hero)).toMatchObject({ ok: true, unchanged: true, note: 'Already set' });
  });

  it('still refuses what differs and cannot be written', async () => {
    const { session } = setup();

    expect(await session.edit({ ...hero, at: 'src/components/Nowhere.tsx:4:10' })).toMatchObject({ ok: false });
  });
});
