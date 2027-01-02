<script lang="ts">
  import AskCard from './AskCard.svelte';
  import FeegoMark from './FeegoMark.svelte';
  import { ai } from './ai-state.svelte';
  import { nameOf } from './chat-face';
  import { faceSeed } from './chat-panels';
  import { acceptOffer, dismissOffer, goBack, view } from './view-actions.svelte';

  const FACE_PX = 20;
  const asker = $derived(ai.chats.find((chat) => chat.id === view.offer?.request.chat)?.id ?? null);
</script>

{#snippet who()}
  {#if asker}<FeegoMark size={FACE_PX} seed={faceSeed(asker)} />{:else}<FeegoMark size={FACE_PX} />{/if}
  <span>{asker ? nameOf(ai.chats, asker) : 'Your agent'} wants to show you</span>
{/snippet}

{#if view.offer}
  <AskCard {who} text={view.offer.text} action="Show me" testid="view" onaction={acceptOffer} ondismiss={dismissOffer} />
{:else if view.back}
  <div class="line" role="status" data-testid="view-line">
    <button type="button" class="go" data-testid="view-back" onclick={goBack}>{view.back}</button>
  </div>
{/if}

<style>
  .line {
    display: flex;
    padding: 4px;
    border-radius: 999px;
    background: var(--sh-card);
    color: var(--ui-text);
    font-size: var(--sh-t14);
    box-shadow: var(--sh-shadow);
    pointer-events: auto;
    -webkit-app-region: no-drag;
  }

  .go {
    height: var(--sh-h32);
    padding: 0 14px;
    border: 0;
    border-radius: 999px;
    background: var(--sh-hover);
    color: #fff;
    font: inherit;
    cursor: pointer;
  }
</style>
