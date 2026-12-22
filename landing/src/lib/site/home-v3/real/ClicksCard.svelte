<script lang="ts">
  import Lazy from './Lazy.svelte';
  import { ProposalState } from '../../../../../../inspect/src/host/proposals/proposal';
  import type { DeckCard } from '../../../../../../inspect/src/webview/review-deck';

  const LINE = 'why not cut the clicks from 3 to 1?';

  const CARDS: DeckCard[] = [
    {
      key: 'run:clicks',
      takes: [
        {
          proposal: { id: 'clicks', agent: 'claude', project: 'feega-site', route: '/download', line: LINE, variant: 'clicks', signal: { kind: 'run', fingerprint: 'clicks' }, state: ProposalState.Ready, at: '2026-12-20T09:00:00Z' },
          shape: { routes: ['/download'], files: 1 },
          run: { pr: { number: 143, url: '#' }, prompt: LINE, summary: 'Put the download button on the first screen.', files: ['src/routes/download/+page.svelte'] }
        }
      ]
    }
  ];

  const props = { cards: CARDS, base: '', variantUrl: () => null, ondecide: () => undefined };
</script>

<div class="clicks-deck">
  <Lazy load={() => import('../../../../../../inspect/src/webview/ReviewDeck.svelte')} {props} height={0} />
</div>

<style>
  .clicks-deck :global(.actions) {
    gap: 8px;
  }

  .clicks-deck :global(.act.circle) {
    width: 38px;
    height: 38px;
  }

  .clicks-deck :global(.act.primary) {
    height: 38px;
    padding: 0 14px;
    font-size: 13px;
    white-space: nowrap;
  }
</style>
