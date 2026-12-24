<script lang="ts">
  import BringInRow from './BringInRow.svelte';
  import PixelFeego from './PixelFeego.svelte';
  import { answerAsk, asks } from './feego-asks.svelte';

  let { empty }: { empty: boolean } = $props();
</script>

{#each asks.list as ask (ask.id)}
  <div class="ask" data-testid="feego-ask">
    <p>{ask.text}</p>
    <div class="buttons">
      {#each ask.actions as action, i (action.label)}
        <button type="button" class={i === 0 ? 'main' : 'quiet'} data-testid="feego-ask-action" onclick={() => answerAsk(ask.id, action)}>{action.label}</button>
      {/each}
      <button type="button" class="quiet" data-testid="feego-ask-dismiss" onclick={() => answerAsk(ask.id, ask.dismiss)}>{ask.dismiss.label}</button>
    </div>
  </div>
{/each}

{#if empty && asks.list.length === 0}
  <div class="empty" data-testid="chat-empty">
    <PixelFeego width={120} />
    <p>what are we changing?</p>
    <BringInRow />
  </div>
{/if}

<style>
  .ask {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 8px 16px;
    padding: 16px 18px;
    border-radius: 24px;
    background: #1c1c1c;
    color: var(--ui-text);
    font-size: 16px;
  }

  .ask p {
    margin: 0;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  button {
    height: 40px;
    padding: 0 18px;
    border: 0;
    border-radius: 20px;
    font: inherit;
    font-size: 15px;
    cursor: pointer;
  }

  .main {
    background: var(--ui-orange);
    color: #fff;
  }

  .quiet {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .quiet:hover {
    background: var(--ui-input-hover);
  }

  .empty {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding-bottom: 16px;
    color: var(--ui-text-2);
    font-size: 18px;
  }

  .empty p {
    margin: 0;
  }
</style>
