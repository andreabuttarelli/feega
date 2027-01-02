import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';

const wire = vi.hoisted(() => ({ heard: (_: unknown) => undefined as void, sent: [] as unknown[] }));

vi.mock('../host', () => ({ desktopShell: undefined, toHost: (message: unknown) => wire.sent.push(message), fromHost: (heard: typeof wire.heard) => (wire.heard = heard) }));

import ProposalChanges from './ProposalChanges.svelte';
import { start } from './swipe-deck.svelte';

const change = (id: string, title: string, linked: string[]) => ({ id, title, linked, added: 1, removed: 0, files: [] });

it('removes linked changes together and applies what is left', () => {
  start();
  const shown = mount(ProposalChanges, { target: document.body, props: { id: 'p1', agent: 'Designer', onask: () => undefined } });
  wire.heard({ kind: ToView.ProposalParts, id: 'p1', parts: { version: 'v', changes: [change('c1', 'Open', ['c2']), change('c2', 'Close', ['c1']), change('c3', 'Footer', [])] } } as ViewMessage);
  flushSync();

  document.querySelector<HTMLElement>('[data-testid=proposal-change-remove]')!.click();
  flushSync();
  document.querySelector<HTMLElement>('[data-testid=proposal-changes-apply]')!.click();

  expect((wire.sent as HostMessage[]).at(-1)).toEqual({ kind: ToHost.ProposalAccept, id: 'p1', choice: { version: 'v', keep: ['c3'] } });
  unmount(shown);
});
