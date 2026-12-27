<script lang="ts">
  import type { DeckCard } from '../../../../packages/swipe-model/src';
  import Pictures from './Pictures.svelte';
  import { Shape, wordsOf } from './card-words';
  import { proposalOf, shapeOf, staleOf } from './swipe-deck.svelte';

  type Props = { card: DeckCard; big?: boolean };

  let { card, big = false }: Props = $props();

  const words = $derived(wordsOf(card, shapeOf(card)));
  const proposal = $derived(proposalOf(card));
  const stale = $derived(staleOf(card));
</script>

<div class="body" class:big data-shape={words.shape}>
  <h3 data-testid="swipe-title">{words.title}</h3>
  {#if words.line}<p class="line" data-testid="swipe-line">{words.line}</p>{/if}
  {#if words.findings.length}
    <ul class="findings">{#each words.findings as finding (finding)}<li>{finding}</li>{/each}</ul>
  {/if}
  {#if words.shape === Shape.Change && proposal}<Pictures id={proposal.id} />{/if}
  {#if stale}<p class="warn" role="alert" data-testid="swipe-stale">{stale}</p>{/if}
</div>

<style>
  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
  }

  h3 {
    margin: 0;
    color: #f1efe9;
    font-size: var(--sh-t26);
    font-weight: 500;
    letter-spacing: -0.04em;
    line-height: 1.05;
  }

  .big h3 {
    font-size: var(--sh-t34);
    letter-spacing: -0.05em;
  }

  .line {
    margin: 0;
    color: #b9b4aa;
    font-size: var(--sh-t14);
  }

  .findings {
    display: grid;
    gap: 4px;
    margin: 0;
    padding-left: 18px;
    color: #b9b4aa;
    font-size: var(--sh-t13);
  }

  .warn {
    margin: 0;
    color: #ff8a57;
    font-size: var(--sh-t12-5);
  }
</style>
