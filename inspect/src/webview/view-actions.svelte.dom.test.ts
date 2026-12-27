import { expect, it, vi } from 'vitest';
import { Seen, ShowAction, ShowKind, ShowSource } from '../agents/show-steps';
import { ToHost, ToView, type ViewMessage } from '../messages';

const host = vi.hoisted(() => ({ hear: (_: unknown) => undefined as unknown, toHost: vi.fn() }));
vi.mock('./host', () => ({ toHost: host.toHost, fromHost: (handle: (message: unknown) => unknown) => void (host.hear = handle) }));

import { SideTab } from './chat-layout';
import { ChatSide, Drop, oneView, paneOf, placed, settled, type Layout, type Spot } from './pane-layout';
import { newTab, type Tab } from './tab-bar';
import { mountShow, type ViewDriver } from './view-actions.svelte';

const still = { layout: () => oneView(ChatSide.Left, ['home'], 'home'), room: () => ({ w: 1000, h: 800 }), live: () => true, arrange: () => undefined };

it('opens a Markdown file as a document tab and refuses any other file', async () => {
  const open = vi.fn(async () => undefined);
  mountShow({ tabs: () => [], active: () => 'home', ...still, open, facts: () => ({ page: '/', device: null, theme: null, language: null, selection: null }) } as unknown as ViewDriver);

  const steps = ['reports/week.md', '.env'].map((target) => ({ action: ShowAction.Open, kind: ShowKind.Document, target }));
  host.hear({ kind: ToView.Show, request: { id: 'doc', steps, why: '', source: ShowSource.Feego, askedAgoMs: 0 } } as ViewMessage);
  await vi.waitFor(() => expect(host.toHost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.ShowResult, id: 'doc' })));

  expect(open.mock.calls.map((call: unknown[]) => call.slice(0, 2))).toEqual([[SideTab.Document, { key: 'reports/week.md', label: 'week.md' }]]);
});

it('points at the element on the device it has just switched to', async () => {
  let device: string | null = null;
  const outline = vi.fn(async () => ({ seen: Seen.Shown, undo: null }));
  mountShow({ tabs: () => [], active: () => 'home', ...still, device: (size: string) => (device = size), outline, facts: () => ({ page: '/', device, theme: null, language: null, selection: null }) } as unknown as ViewDriver);

  const steps = [{ action: ShowAction.Device, value: 'phone' }, { action: ShowAction.Element, selector: '#faq' }];
  host.hear({ kind: ToView.Show, request: { id: 'r1', steps, why: '', source: ShowSource.Feego, askedAgoMs: 0 } } as ViewMessage);
  await vi.waitFor(() => expect(host.toHost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.ShowResult })));

  expect(outline).toHaveBeenCalledWith('/', '#faq', 'phone', expect.any(Number));
});

it('arranges the views and the chat through the same layout, and answers with what came out', async () => {
  const tabs: Tab[] = [newTab(SideTab.Page, '/', 'home')];
  const page = tabs[0].id;
  let layout: Layout = oneView(ChatSide.Left, [page], page);
  const open = vi.fn(async (kind: SideTab, _: unknown, spot?: Spot) => {
    const tab = newTab(kind, null, kind);
    tabs.push(tab);
    layout = settled(layout, tabs.map((one) => one.id), page);
    spot && (layout = placed(layout, tab.id, paneOf(layout, spot.beside)!.id, spot.drop));
  });
  mountShow({ ...still, tabs: () => tabs, active: () => layout.columns.flatMap((column) => column.panes).find((pane) => pane.id === layout.focus)!.shown, layout: () => layout, arrange: (next: Layout) => (layout = next), open, facts: () => ({ page: '/', device: null, theme: null, language: null, selection: null }) } as unknown as ViewDriver);
  host.toHost.mockClear();

  const steps = [{ action: ShowAction.Place, kind: ShowKind.Flow }, { action: ShowAction.Place, kind: ShowKind.Changes, where: Drop.Below, share: 30 }, { action: ShowAction.Chat, value: 'right' }, { action: ShowAction.Chat, value: 'up' }, { action: ShowAction.Place, target: 'gone' }];
  host.hear({ kind: ToView.Show, request: { id: 'views', steps, why: '', source: ShowSource.Feego, askedAgoMs: 0 } } as ViewMessage);
  await vi.waitFor(() => expect(host.toHost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.ShowResult, id: 'views' })));

  const calls = host.toHost.mock.calls.map(([message]) => message);
  expect(calls.at(-1).results.map((one: { outcome: string }) => one.outcome)).toEqual(['done', 'done', 'done', 'not-possible', 'not-possible']);
  expect(calls.at(-2)).toMatchObject({ kind: ToHost.Seeing, seeing: { layout: { chat: 'right', columns: [{ share: 50, views: [{ shown: page }] }, { share: 50, views: [{ share: 70 }, { share: 30 }] }] } } });
});
