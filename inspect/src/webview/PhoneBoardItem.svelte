<script lang="ts">
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import Copy from '@lucide/svelte/icons/copy';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import type { Item } from '../../../packages/boards/src/model';
  import { Edit, ITEM_SHEET } from './phone-board';

  type Props = { item: Item; onwrite: (content: string) => void; onask: (text: string) => void; onduplicate: () => void; onremove: () => void; onclose: () => void };

  let { item, onwrite, onask, onduplicate, onremove, onclose }: Props = $props();

  const spec = $derived(ITEM_SHEET[item.kind]);
  let question = $state('');

  function ask(e: SubmitEvent) {
    e.preventDefault();
    const text = question.trim();
    question = '';
    onask(text);
  }
</script>

<section class="card" aria-label={`Selected ${spec.name}`} data-testid="phone-board-item">
  <header>
    <h2>{spec.name}</h2>
    <div class="actions">
      <button type="button" aria-label="Duplicate" data-testid="board-item-duplicate" onclick={onduplicate}><Copy size={18} /></button>
      <button type="button" aria-label="Delete" data-testid="board-item-delete" onclick={onremove}><Trash2 size={18} /></button>
      <button type="button" aria-label="Close" data-testid="board-item-close" onclick={onclose}><X size={18} /></button>
    </div>
  </header>
  {#if spec.edit === Edit.Text}
    <textarea rows="3" aria-label="Text" value={item.content} oninput={(e) => onwrite(e.currentTarget.value)} data-testid="board-item-text"></textarea>
  {/if}
  <form class="ask" onsubmit={ask}>
    <input type="text" placeholder={`ask Feego about this ${spec.name}`} aria-label="Ask Feego" bind:value={question} />
    <button type="submit" class="send" aria-label="Send" data-testid="board-item-ask"><ArrowUp size={18} /></button>
  </form>
</section>

<style>
  .card {
    position: fixed;
    right: 12px;
    bottom: calc(104px + env(safe-area-inset-bottom));
    left: 12px;
    z-index: 30;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px 14px;
    border: 1px solid var(--ui-divider);
    border-radius: 24px;
    background: var(--ui-bg);
    box-shadow: 0 16px 48px rgb(0 0 0 / 0.45);
    color: var(--ui-text);
    font-size: 16px;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 500;
    letter-spacing: -0.04em;
  }

  .actions {
    display: flex;
    gap: 6px;
  }

  .actions button,
  .send {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  textarea,
  .ask input {
    box-sizing: border-box;
    width: 100%;
    border: 1px solid var(--ui-divider);
    border-radius: 16px;
    background: var(--ui-input);
    color: inherit;
    font: inherit;
    font-size: 16px;
  }

  textarea {
    padding: 12px;
    resize: none;
  }

  .ask {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .ask input {
    height: 44px;
    padding: 0 14px;
  }

  .send {
    flex: none;
    background: var(--phone-feego);
    color: #fff;
  }
</style>
