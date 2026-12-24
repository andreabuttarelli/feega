<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import { Decision } from '../../../../packages/swipe-model/src';
  import { PictureSide } from '../../host/proposals/pictures';
  import Shot from './Shot.svelte';
  import { count, current, decide, failure, pictures, staleOf, start, wantPictures } from './swipe-deck.svelte';
  import { lowerTitle } from './swipe-words';

  const card = $derived(count() === 1 ? current() : null);
  const shots = $derived(card ? pictures[card.members[0].replace('proposal:', '')] : undefined);
  const stale = $derived(card ? staleOf(card) : null);

  onMount(start);

  const cardId = $derived(card?.id ?? null);

  $effect(() => {
    void cardId;
    untrack(() => card && wantPictures(card));
  });
</script>

{#if card}
  <article class="card" data-testid="chat-proposal">
    <h3>{lowerTitle(card.title)}</h3>
    <p class="why">{card.why}</p>
    <div class="shots">
      <Shot picture={shots?.[PictureSide.Before]} label="before" />
      <Shot picture={shots?.[PictureSide.After]} label="after" />
    </div>
    {#if stale}<p class="warn" role="alert">{stale}</p>{/if}
    {#if failure()}<p class="warn" role="alert" data-testid="swipe-failure">{failure()}</p>{/if}
    <div class="actions">
      <button type="button" class="no" aria-label="Refuse" data-testid="chat-proposal-no" onclick={() => decide(Decision.No)}><X size={16} /></button>
      <button type="button" class="yes" data-testid="chat-proposal-yes" onclick={() => decide(Decision.Yes)}>bring it into your code</button>
    </div>
  </article>
{/if}

<style>
  .card {
    display: grid;
    gap: 10px;
    margin: 6px 14px 10px;
    padding: 16px;
    border-radius: 22px;
    background: #1c1c1c;
  }

  h3 {
    margin: 0;
    color: #f1efe9;
    font-size: 26px;
    font-weight: 500;
    letter-spacing: -0.04em;
    line-height: 1.05;
  }

  .why {
    margin: 0;
    color: #b9b4aa;
    font-size: 14px;
  }

  .shots {
    display: flex;
    gap: 8px;
  }

  .warn {
    margin: 0;
    color: #ff8a57;
    font-size: 12.5px;
  }

  .actions {
    display: flex;
    gap: 8px;
  }

  button {
    height: 44px;
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .no {
    display: grid;
    width: 44px;
    place-items: center;
    background: #2a2a2a;
    color: #f1efe9;
  }

  .yes {
    flex: 1;
    background: #ff5100;
    color: #fff;
  }
</style>
