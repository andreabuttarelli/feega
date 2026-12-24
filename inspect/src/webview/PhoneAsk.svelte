<script lang="ts">
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import FeegoMark from './FeegoMark.svelte';

  type Props = { about: string; onask: (text: string) => void; chip?: string; focusTick?: number };

  let { about, onask, chip = '', focusTick = 0 }: Props = $props();

  let field = $state<HTMLInputElement | null>(null);

  $effect(() => {
    focusTick && field?.focus();
  });

  let question = $state('');

  function ask(e: SubmitEvent) {
    e.preventDefault();
    const text = question.trim();
    if (!text) {
      return;
    }
    question = '';
    onask(text);
  }
</script>

<form class="ask" onsubmit={ask}>
  <FeegoMark size={34} />
  {#if chip}<span class="chip">{chip}</span>{/if}
  <input bind:this={field} type="text" placeholder={`ask Feego about this ${about}`} aria-label="Ask Feego" bind:value={question} />
  <button type="submit" class="send" aria-label="Send" data-testid="phone-ask-send"><ArrowUp size={18} /></button>
</form>

<style>
  .ask {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 54px;
    padding: 0 8px;
    border-radius: 27px;
    background: var(--ui-input);
  }

  .chip {
    flex: none;
    padding: 4px 10px;
    border-radius: 12px;
    background: var(--ui-bg);
    color: var(--ui-text-2);
    font-size: 13px;
  }

  .ask input {
    flex: 1;
    min-width: 0;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
    outline: none;
    user-select: text;
    -webkit-user-select: text;
  }

  .send {
    display: grid;
    flex: none;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--phone-pick);
    color: #fff;
  }
</style>
