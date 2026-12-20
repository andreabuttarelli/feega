<script lang="ts">
  import Lazy from './Lazy.svelte';
  import { ProposalState } from '../../../../../../inspect/src/host/proposals/proposal';
  import type { DeckCard } from '../../../../../../inspect/src/webview/review-deck';

  const take = (id: string, line: string, summary: string, files: string[]) => ({
    proposal: { id, agent: 'designer', project: 'feega-site', route: '/pricing', line, variant: id, signal: { kind: 'run', fingerprint: id }, state: ProposalState.Ready, at: '2026-12-20T09:00:00Z' },
    shape: { routes: ['/pricing'], files: files.length },
    run: { pr: { number: 142, url: '#' }, prompt: line, summary, files }
  });

  const CARDS: DeckCard[] = [
    { key: 'run:cta', takes: [take('cta', 'make the cta a pill', 'Rounded the hero button to match the pricing button.', ['src/lib/Hero.svelte'])] },
    { key: 'run:copy', takes: [take('copy', 'shorten the pricing copy', 'Cut the pricing intro to one line.', ['src/lib/Pricing.svelte'])] }
  ];

  const props = { cards: CARDS, base: '', variantUrl: () => null, ondecide: () => undefined };
</script>

<div class="deck-cell">
  <Lazy load={() => import('../../../../../../inspect/src/webview/ReviewDeck.svelte')} {props} height={456} />
</div>

<style>
  .deck-cell {
    display: grid;
    height: 100%;
  }

  .deck-cell :global(.actions) {
    gap: 8px;
  }

  .deck-cell :global(.act.circle) {
    width: 38px;
    height: 38px;
  }

  .deck-cell :global(.act.primary) {
    height: 38px;
    padding: 0 14px;
    font-size: 13px;
    white-space: nowrap;
  }
</style>
