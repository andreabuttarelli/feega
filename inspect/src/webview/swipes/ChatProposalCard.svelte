<script lang="ts">
  import { untrack } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import { Decision } from '../../../../packages/swipe-model/src';
  import CardBody from './CardBody.svelte';
  import { openBeforeAfter, Tone } from '../before-after/before-after.svelte';
  import { SourceKind } from '../before-after/source';
  import { Shape, wordsOf } from './card-words';
  import { current, decide, failure, proposalOf, shapeOf, wantPictures } from './swipe-deck.svelte';

  const card = $derived(current());
  const cardId = $derived(card?.id ?? null);
  const words = $derived(card ? wordsOf(card, shapeOf(card)) : null);

  const proposal = $derived(card ? proposalOf(card) : null);

  function compare(id: string, route: string, title: string, yes: string) {
    openBeforeAfter({
      from: { kind: SourceKind.Page, ref: route },
      to: { kind: SourceKind.Proposal, ref: id },
      route,
      title,
      actions: [
        { label: 'Close this proposal', tone: Tone.Quiet, run: () => decide(Decision.No) },
        { label: yes, tone: Tone.Primary, run: () => decide(Decision.Yes) }
      ]
    });
  }

  $effect(() => {
    void cardId;
    untrack(() => card && wantPictures(card));
  });
</script>

{#if card && words}
  <article class="card" data-testid="chat-proposal">
    <CardBody {card} />
    {#if failure()}<p class="warn" role="alert" data-testid="swipe-failure">{failure()}</p>{/if}
    {#if words.shape === Shape.Change && proposal && !proposal.data}<button type="button" class="see" data-testid="chat-proposal-compare" onclick={() => compare(proposal.id, proposal.route, words.title, words.yes)}>see before and after</button>{/if}
    <div class="actions">
      <button type="button" class="no" aria-label="Close this card" data-testid="chat-proposal-no" onclick={() => decide(Decision.No)}><X size={16} /></button>
      <button type="button" class="yes" data-testid="chat-proposal-yes" onclick={() => decide(Decision.Yes)}>{words.yes}</button>
    </div>
  </article>
{/if}

<style>
  .card {
    display: grid;
    gap: 12px;
    padding: 16px;
  }

  .warn {
    margin: 0;
    color: #ff8a57;
    font-size: var(--sh-t12-5);
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  button {
    height: var(--sh-h44);
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .see,
  .no {
    background: var(--sh-raised);
    color: #f1efe9;
  }

  .no {
    display: grid;
    width: var(--sh-h44);
    place-items: center;
  }

  .yes {
    flex: 1;
    background: var(--sh-warm);
    color: #fff;
  }
</style>
