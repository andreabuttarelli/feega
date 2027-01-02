<script lang="ts">
  import { untrack } from 'svelte';
  import { CardKind, type DeckCard } from '../../../packages/swipe-model/src';
  import type { Proposal } from '../host/proposals/proposal';
  import type { FileDiff } from '../messages';
  import DiffView from './DiffView.svelte';
  import ProposalCheck from './ProposalCheck.svelte';
  import { openBeforeAfter } from './before-after/before-after.svelte';
  import { SourceKind } from './before-after/source';
  import Pictures from './swipes/Pictures.svelte';
  import ProposalChanges from './swipes/ProposalChanges.svelte';
  import { facts, proposalsOf, staleOf, wantParts, wantPictures } from './swipes/swipe-deck.svelte';
  import { lowerTitle } from './swipes/swipe-words';

  let { card }: { card: DeckCard } = $props();

  const pages = $derived(proposalsOf(card).filter((one) => !one.data));
  const stale = $derived(staleOf(card));
  const diffs = $derived(card.preview.kind === CardKind.AgentWork ? ((card.preview.diffs ?? []) as FileDiff[]) : []);
  let picking = $state<string | null>(null);

  const suffix = (page: Proposal) => (pages.length > 1 ? `: ${lowerTitle(page.line)}` : '');

  function pick(id: string) {
    picking = picking === id ? null : id;
    picking && wantParts(picking);
  }

  const compare = ({ id, route, line }: Proposal) => openBeforeAfter({ from: { kind: SourceKind.Page, ref: route }, to: { kind: SourceKind.Proposal, ref: id }, route, title: lowerTitle(line) });

  $effect(() => {
    void card.id;
    void pages.length;
    untrack(() => wantPictures(card));
  });
</script>

{#if stale}<p class="warn" role="alert" data-testid="inbox-stale">{stale}</p>{/if}
{#if pages.length}
  <Pictures id={pages[0].id} />
  {#each pages as page (page.id)}
    <div class="links">
      <button type="button" data-testid="inbox-compare" onclick={() => compare(page)}>See before and after{suffix(page)}</button>
      <button type="button" data-testid="inbox-pick" aria-expanded={picking === page.id} onclick={() => pick(page.id)}>Choose changes{suffix(page)}</button>
    </div>
    {#if picking === page.id}<ProposalChanges id={page.id} agent={page.agent} onask={(note) => facts.talk(card, note)} />{/if}
    <ProposalCheck proposal={page} />
  {/each}
{/if}
{#if diffs.length}
  <details data-testid="inbox-files">
    <summary>See the files</summary>
    <DiffView {diffs} testid="inbox-diffs" />
  </details>
{/if}

<style>
  .warn {
    margin: 0;
    color: #ff8a57;
    font-size: 13px;
    line-height: 18px;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
  }

  .links button,
  summary {
    min-height: 28px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 13px;
    line-height: 28px;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  .links button:hover,
  summary:hover {
    color: var(--ui-text);
  }
</style>
