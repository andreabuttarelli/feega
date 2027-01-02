import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ComputerLine } from '../../../inspect/src/host/peer/computer-link';
import type { ComputerWire } from '../../../inspect/src/host/peer/computer-lines';
import { askOf, ShareKind, type SharedProject } from '../../../inspect/src/host/peer/inbox-share';
import { InboxAct, type InboxItem } from '../../../inspect/src/webview/inbox-item';
import { inboxDesk } from './inbox-desk';
import { sharedSidebar } from './shared-sidebar';

const item: InboxItem = { id: 'note:1', agent: 'Designer', chat: 'c1', title: 'Pick a headline', body: 'Two are ready.', yes: 'Use it', answers: [], sure: false, undoes: [], at: 1, seen: false, later: false, busy: false, failure: null, replies: 0, tries: 0 };
const yes = JSON.stringify({ project: 'site', ask: { act: InboxAct.Yes, id: 'note:1' } });

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

const studio = () => {
  const acts: string[] = [];
  const projects: SharedProject[] = [{ key: 'site', name: 'Site', inbox: [item] }];
  const own = inboxDesk({ email: () => 'ada@x.test', projects: () => projects, act: (project, ask) => void acts.push(`${project}:${ask.act}:${ask.id}`), say: () => undefined, changed: () => publish() });
  let line: { push: (message: object) => void; end: () => void; watching: boolean } | null = null;
  const publish = () => line?.watching && line.push(own.rows());

  const open = async (): Promise<ComputerLine> => {
    const listeners = new Set<(message: ComputerWire) => void>();
    let end = () => undefined as void;
    const ended = new Promise<void>((resolve) => (end = resolve));
    const mine = { push: (message: object) => listeners.forEach((listener) => listener(JSON.parse(JSON.stringify(message)))), end, watching: false };
    line = mine;

    return {
      ended,
      say: (message: ComputerWire) => {
        message.kind === 'ai-list' && queueMicrotask(() => mine.push({ kind: 'ai-chats', chats: [] }));
        if (message.kind === ShareKind.Watch) {
          mine.watching = true;
          publish();
        }
        const ask = askOf(JSON.parse(JSON.stringify(message)));
        ask && own.take(ask);
      },
      heard: (listener: (message: ComputerWire) => void) => (listeners.add(listener), () => void listeners.delete(listener)),
      close: () => end(),
      lost: () => end()
    } as unknown as ComputerLine;
  };

  return { acts, open, drop: () => line?.end() };
};

const laptop = (there: ReturnType<typeof studio>, data = mkdtempSync(join(tmpdir(), 'feega-inbox-'))) => {
  const state = { email: 'ada@x.test' as string | null, online: true, listed: true };
  let shared: ReturnType<typeof sharedSidebar> | null = null;
  const inbox = inboxDesk({ data, email: () => state.email, projects: () => [], act: () => undefined, say: (computer, message) => void shared?.say(computer, message), changed: () => undefined });
  shared = sharedSidebar({
    computers: async () => (state.listed ? [{ id: 'studio', name: 'Studio', online: state.online }] : []),
    open: async () => (state.online ? there.open() : Promise.reject(new Error('off'))),
    rail: { synced: () => ({ groups: [], pins: [] }), merge: () => false },
    account: { email: () => state.email, follow: () => undefined },
    inbox,
    changed: () => undefined,
    later: () => () => undefined
  });
  const refresh = async () => {
    await shared!.refresh();
    await settled();
  };

  return { data, state, inbox, shared, refresh, away: () => inbox.away(shared!.online()) };
};

describe('the Inbox of another computer on this desk', () => {
  it('arrives when the line opens, and an answer reaches its owner', async () => {
    const there = studio();
    const here = laptop(there);
    await here.refresh();
    expect(here.away()).toMatchObject([{ computer: 'studio', name: 'Studio', online: true, projects: [{ key: 'site', inbox: [{ id: 'note:1' }] }] }]);

    here.inbox.ask('studio', yes);

    expect(there.acts).toEqual(['site:yes:note:1']);
    expect(here.away()[0].queued).toEqual([]);
  });

  it('keeps an answer given while the owner is off, over a restart, and sends it once when it is back', async () => {
    const there = studio();
    const before = laptop(there);
    await before.refresh();
    before.state.online = false;
    there.drop();
    await before.refresh();
    expect(before.away()).toMatchObject([{ online: false }]);
    before.inbox.ask('studio', yes);
    before.shared.stop();
    expect(there.acts).toEqual([]);
    expect(statSync(join(before.data, 'inbox.json')).mode & 0o777).toBe(0o600);

    const after = laptop(there, before.data);
    expect(after.away()).toMatchObject([{ online: false, queued: [{ id: 'note:1' }] }]);
    await after.refresh();
    await after.refresh();

    expect(there.acts).toEqual(['site:yes:note:1']);
    expect(after.away()).toMatchObject([{ online: true, queued: [] }]);
  });

  it('forgets everything for another account, on sign out, and for a computer that left', async () => {
    const there = studio();
    const first = laptop(there);
    await first.refresh();
    first.shared.stop();

    const other = laptop(there, first.data);
    other.state.email = null;
    expect(other.away()).toEqual([]);
    other.state.email = 'eve@x.test';
    expect(other.away()).toEqual([]);
    other.state.email = 'ada@x.test';
    expect(other.away()).toEqual([]);

    const gone = laptop(there);
    await gone.refresh();
    gone.state.listed = false;
    await gone.refresh();
    expect(gone.away()).toEqual([]);

    const out = laptop(there);
    await out.refresh();
    out.shared.signOut();
    expect(out.away()).toEqual([]);
  });
});
