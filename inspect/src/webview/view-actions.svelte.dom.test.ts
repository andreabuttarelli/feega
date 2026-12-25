import { expect, it, vi } from 'vitest';
import { Seen, ShowAction, ShowKind, ShowSource } from '../agents/show-steps';
import { ToHost, ToView, type ViewMessage } from '../messages';

const host = vi.hoisted(() => ({ hear: (_: unknown) => undefined as unknown, toHost: vi.fn() }));
vi.mock('./host', () => ({ toHost: host.toHost, fromHost: (handle: (message: unknown) => unknown) => void (host.hear = handle) }));

import { SideTab } from './chat-layout';
import { mountShow, type ViewDriver } from './view-actions.svelte';

it('opens a Markdown file as a document tab and refuses any other file', async () => {
  const open = vi.fn(async () => undefined);
  mountShow({ tabs: () => [], active: () => 'home', beside: () => null, open, facts: () => ({ page: '/', device: null, theme: null, language: null, selection: null }) } as unknown as ViewDriver);

  const steps = ['reports/week.md', '.env'].map((target) => ({ action: ShowAction.Open, kind: ShowKind.Document, target }));
  host.hear({ kind: ToView.Show, request: { id: 'doc', steps, why: '', source: ShowSource.Feego, askedAgoMs: 0 } } as ViewMessage);
  await vi.waitFor(() => expect(host.toHost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.ShowResult, id: 'doc' })));

  expect(open.mock.calls).toEqual([[SideTab.Document, { key: 'reports/week.md', label: 'week.md' }]]);
});

it('points at the element on the device it has just switched to', async () => {
  let device: string | null = null;
  const outline = vi.fn(async () => ({ seen: Seen.Shown, undo: null }));
  mountShow({ tabs: () => [], active: () => 'home', beside: () => null, device: (size: string) => (device = size), outline, facts: () => ({ page: '/', device, theme: null, language: null, selection: null }) } as unknown as ViewDriver);

  const steps = [{ action: ShowAction.Device, value: 'phone' }, { action: ShowAction.Element, selector: '#faq' }];
  host.hear({ kind: ToView.Show, request: { id: 'r1', steps, why: '', source: ShowSource.Feego, askedAgoMs: 0 } } as ViewMessage);
  await vi.waitFor(() => expect(host.toHost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.ShowResult })));

  expect(outline).toHaveBeenCalledWith('/', '#faq', 'phone', expect.any(Number));
});
