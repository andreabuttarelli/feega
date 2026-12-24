<script lang="ts">
  import type { FaceProps } from '../chat-registry.svelte';
  import SwipesFace from '../SwipesFace.svelte';
  import ChatProposalCard from './ChatProposalCard.svelte';
  import ChoiceDeck from './ChoiceDeck.svelte';
  import { choices } from './choices.svelte';
  import { count, ui } from './swipe-deck.svelte';

  type Props = FaceProps & { room: number };

  let { def, store, shared, room }: Props = $props();

  let grown = $state(false);

  $effect(() => {
    if (!ui.open) {
      grown = false;
      return;
    }
    count() > 1 && (grown = true);
  });
</script>

{#if ui.open && (count() > 0 || grown || choices.flow)}
  <div class="over" data-testid="swipes-overlay">
    <div class="sheet" class:grown={grown || choices.flow} style:--room="{room}px">
      {#if choices.flow}
        <ChoiceDeck />
      {:else if grown}
        <SwipesFace {def} {store} {shared} />
      {:else}
        <ChatProposalCard />
      {/if}
    </div>
  </div>
{/if}

<style>
  .over {
    position: relative;
    z-index: 8;
    height: 0;
  }

  .sheet {
    position: absolute;
    top: 0;
    right: 12px;
    left: 12px;
    display: flex;
    flex-direction: column;
    max-height: var(--room);
    overflow: auto;
    border-radius: 24px;
    background: var(--sh-card);
    box-shadow: 0 24px 70px rgb(0 0 0 / 0.6);
  }

  .sheet.grown {
    height: var(--room);
  }
</style>
