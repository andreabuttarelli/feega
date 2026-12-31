<script lang="ts">
  import { ai } from './ai-state.svelte';
  import { nameOf, shownDefName } from './chat-face';
  import { AiState } from '../messages';
  import { Face, showFace, type FaceProps } from './chat-registry.svelte';
  import ChatProposalCard from './swipes/ChatProposalCard.svelte';

  let { def, store, controls }: FaceProps = $props();

  const working = $derived(store?.state === AiState.Busy);
  const chatName = $derived((store?.chat && nameOf(ai.chats, store.chat)) || shownDefName(def));
</script>

{#snippet above()}
  <div class="above">
    <ChatProposalCard />
    {#if working}
      <button type="button" class="working" data-testid="controls-working" onclick={() => showFace(Face.Chat)}>{chatName} is working. Tap to see</button>
    {/if}
  </div>
{/snippet}

<div class="face" data-testid="face-controls" aria-label="Controls for {chatName}">
  {#if controls}{@render controls(above)}{/if}
</div>

<style>
  .face {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .above {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 0;
    overflow-y: auto;
    padding: 0 16px;
  }

  :global(.sheet) > .above {
    max-height: 42%;
  }

  .working {
    height: 32px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 13px;
    text-align: left;
  }
</style>
