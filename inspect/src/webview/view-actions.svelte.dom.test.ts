import { expect, it, vi } from 'vitest';
import { Seen, ShowAction, ShowSource } from '../agents/show-steps';
import { ToHost, ToView, type ViewMessage } from '../messages';

const host = vi.hoisted(() => ({ hear: (_: unknown) => undefined as unknown, toHost: vi.fn() }));
vi.mock('./host', () => ({ toHost: host.toHost, fromHost: (handle: (message: unknown) => unknown) => void (host.hear = handle) }));

import { mountShow, type ViewDriver } from './view-actions.svelte';

it('points at the element on the device it has just switched to', async () => {
  let device: string | null = null;
  const outline = vi.fn(async () => ({ seen: Seen.Shown, undo: null }));
  mountShow({ tabs: () => [], active: () => 'home', beside: () => null, device: (size: string) => (device = size), outline, facts: () => ({ page: '/', device, theme: null, language: null, selection: null }) } as unknown as ViewDriver);

  const steps = [{ action: ShowAction.Device, value: 'phone' }, { action: ShowAction.Element, selector: '#faq' }];
  host.hear({ kind: ToView.Show, request: { id: 'r1', steps, why: '', source: ShowSource.Feego, askedAgoMs: 0 } } as ViewMessage);
  await vi.waitFor(() => expect(host.toHost).toHaveBeenCalledWith(expect.objectContaining({ kind: ToHost.ShowResult })));

  expect(outline).toHaveBeenCalledWith('/', '#faq', 'phone', expect.any(Number));
});
