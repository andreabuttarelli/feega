<script lang="ts">
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import FeegoMark from './FeegoMark.svelte';

  type Props = { about: string; onask: (text: string) => void; chip?: string; focusTick?: number };

  let { about, onask, chip = '', focusTick = 0 }: Props = $props();

  let field = $state<HTMLInputElement | null>(null);

  $effect(() => {
    focusTick && field?.focus({ preventScroll: true });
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
  <input bind:this={field} type="text" placeholder={`ask your agent about this ${about}`} aria-label="Ask your agent" bind:value={question} />
  <button type="submit" class="send" aria-label="Send" data-testid="phone-ask-send"><ArrowUp size={18} /></button>
</form>

<style>
  .ask {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: var(--sh-h54);
    padding: 0 8px;
    border-radius: calc(var(--sh-h54) / 2);
    background: var(--ui-input);
  }

  .chip {
    flex: none;
    padding: 4px 10px;
    border-radius: 12px;
    background: var(--ui-bg);
    color: var(--ui-text-2);
    font-size: var(--sh-t13);
  }

  .ask input {
    flex: 1;
    min-width: 0;
    height: var(--sh-h44);
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t16);
    outline: none;
    user-select: text;
    -webkit-user-select: text;
  }

  .ask input:focus-visible {
    outline: none;
    box-shadow: none;
  }

  .ask:focus-within {
    box-shadow: 0 0 0 1px var(--ui-line-strong);
  }

  .send {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h44);
    height: var(--sh-h44);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--phone-pick);
    color: #fff;
  }
</style>
