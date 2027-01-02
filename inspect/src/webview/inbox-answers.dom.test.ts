import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import { ToView } from '../messages';
import { InboxAct, type InboxItem } from './inbox-item';
import type { DeskState, DeskSummary } from './project-menu';

const wire = vi.hoisted(() => ({ heard: (_: unknown) => undefined as void, summaries: [] as unknown[], acts: [] as string[] }));

vi.mock('./host', () => ({
  desktopShell: { desk: { summary: (summary: unknown) => wire.summaries.push(summary), act: (_act: string, _computer: string, text: string) => wire.acts.push(text) } },
  toHost: () => undefined,
  fromHost: (heard: typeof wire.heard) => {
    const before = wire.heard;
    wire.heard = (message) => (before(message), heard(message));
  }
}));

import SwipesFeed from './SwipesFeed.svelte';
import { desk } from './desk-state.svelte';
import { askInbox, entries, inboxCount, sending } from './inbox-entries.svelte';

const item: InboxItem = { id: 'note:1', agent: 'Designer', chat: null, title: 'Pick a headline', body: '', yes: 'Use it', answers: [], sure: false, undoes: [], at: 1, seen: false, later: false, busy: false, failure: null, replies: 0, tries: 0 };

const away = (queued: { project: string; id: string; act: InboxAct }[] = [], unsent = 0) => {
  desk.state = { projects: [], chats: [], awayInbox: [{ computer: 'mini', name: 'Studio', online: true, projects: [{ key: 'site', name: 'Site', inbox: [item] }], queued, unsent }] } as unknown as DeskState;
  flushSync();
};

it('does not call the Inbox empty before the requests are read', () => {
  const feed = mount(SwipesFeed, { target: document.body });
  flushSync();
  expect((wire.summaries as DeskSummary[]).every((summary) => summary.inbox === undefined)).toBe(true);

  wire.heard({ kind: ToView.Swipes, cards: [] });
  flushSync();
  expect((wire.summaries as DeskSummary[]).at(-1)?.inbox).toEqual([]);
  unmount(feed);
});

it('marks a request of another computer as opened once, even when the mark comes back missing', () => {
  away();
  askInbox(entries()[0], InboxAct.Seen);
  away();
  askInbox(entries()[0], InboxAct.Seen);

  expect(wire.acts).toHaveLength(1);
});

it('keeps an answer to another computer on its way until the request changes', () => {
  away();
  askInbox(entries()[0], InboxAct.Yes);
  away([{ project: 'site', id: 'note:1', act: InboxAct.Yes }]);
  away();

  expect(sending(entries()[0])).toBe(true);
});

it('counts the requests that stayed on the other computer', () => {
  away([], 12);

  expect(inboxCount()).toBe(13);
});
