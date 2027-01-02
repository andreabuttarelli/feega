import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import { CardKind, type DeckCard } from '../../../../packages/swipe-model/src';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import type { Proposal } from '../../host/proposals/proposal';

const wire = vi.hoisted(() => ({ heard: (_: unknown) => undefined as void, sent: [] as unknown[] }));

vi.mock('../host', () => ({ desktopShell: undefined, toHost: (message: unknown) => wire.sent.push(message), fromHost: (heard: typeof wire.heard) => (wire.heard = heard) }));

import ChatProposalCard from './ChatProposalCard.svelte';
import { facts, start } from './swipe-deck.svelte';
import { swipe } from '../swipe-state.svelte';

const REASON = 'The page changed since';

const card = { id: 'proposal:one', kind: CardKind.PageChange, title: 'Two ideas', preview: { kind: CardKind.PageChange, route: '/' }, members: ['proposal:one', 'proposal:two'] } as unknown as DeckCard;

const proposal = (id: string) => ({ id, route: '/', line: `Idea ${id}` }) as Proposal;

it('brings a refused card back with its reason, and shows every proposal it holds', async () => {
  facts.proposals = [proposal('one'), proposal('two')];
  swipe.cards = [card];
  start();
  const shown = mount(ChatProposalCard, { target: document.body });
  flushSync();
  expect(document.querySelectorAll('[data-testid=chat-proposal-compare]')).toHaveLength(2);

  document.querySelector<HTMLElement>('[data-testid=chat-proposal-yes]')!.click();
  flushSync();
  const run = (wire.sent as HostMessage[]).find((message) => message.kind === ToHost.SwipesRun) as { rid: string };
  wire.heard({ kind: ToView.SwipesOutcome, rid: run.rid, ok: false, reason: REASON } as ViewMessage);

  await vi.waitFor(() => expect(document.querySelector('[data-testid=swipe-failure]')?.textContent).toBe(REASON));
  unmount(shown);
});
