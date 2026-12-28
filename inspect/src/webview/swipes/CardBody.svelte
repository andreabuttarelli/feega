<script lang="ts">
  import type { DeckCard } from '../../../../packages/swipe-model/src';
  import Pictures from './Pictures.svelte';
  import StageDetails from './StageDetails.svelte';
  import StageWho from './StageWho.svelte';
  import StageWords from './StageWords.svelte';
  import { Shape, wordsOf } from './card-words';
  import { facts, proposalOf, shapeOf, staleOf } from './swipe-deck.svelte';

  type Props = { card: DeckCard; big?: boolean; held?: boolean; details?: boolean };

  let { card, big = false, held = false, details = $bindable(false) }: Props = $props();

  const words = $derived(wordsOf(card, shapeOf(card)));
  const proposal = $derived(proposalOf(card));
  const stale = $derived(staleOf(card));
  const brief = $derived(proposal?.brief);
  const pictured = $derived(words.shape === Shape.Change && proposal !== null);
</script>

<div class="body" class:big data-shape={words.shape}>
  <StageWho agent={card.agent} project={facts.project || (proposal?.project ?? '')} details={Boolean(brief?.details)} ondetails={() => (details = true)} />
  <div class="split" class:pictured>
    {#if pictured && proposal}<div class="picture"><Pictures id={proposal.id} {held} /></div>{/if}
    <div class="side">
      <StageWords ask={words.title} line={words.line} {brief} kind={card.kind} askId="swipe-title" lineId="swipe-line" />
      {#if words.findings.length}
        <ul>{#each words.findings as finding (finding)}<li>{finding}</li>{/each}</ul>
      {/if}
      {#if stale}<p class="warn" role="alert" data-testid="swipe-stale">{stale}</p>{/if}
    </div>
  </div>
  {#if details && brief?.details}<StageDetails text={brief.details} onclose={() => (details = false)} />{/if}
</div>

<style>
  .body {
    container-type: inline-size;
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
  }

  .split {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
  }

  .picture {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .side {
    display: grid;
    flex: none;
    align-content: center;
    gap: 8px;
  }

  @container (min-width: 640px) {
    .split.pictured {
      flex-direction: row;
    }

    .pictured .side {
      width: 36%;
    }
  }

  ul {
    display: grid;
    gap: 4px;
    margin: 0;
    padding-left: 18px;
    color: #cccccc;
    font-size: 13px;
  }

  .warn {
    margin: 0;
    color: #ff8a57;
    font-size: 13px;
  }
</style>
