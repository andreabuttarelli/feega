<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import type { Board } from './boards-mock';

  type Props = { boards: Board[]; open: string | null; onopen: (id: string | null) => void; onnew: () => void };

  let { boards, open, onopen, onnew }: Props = $props();
</script>

<div class="boards" role="tablist" aria-label="Flows boards" data-testid="boards-switch">
  <button type="button" role="tab" aria-selected={open === null} class:on={open === null} data-testid="board-tab-map" onclick={() => onopen(null)}>App map</button>
  {#each boards as board (board.id)}
    <button type="button" role="tab" aria-selected={open === board.id} class:on={open === board.id} data-testid="board-tab" data-board={board.id} onclick={() => onopen(board.id)}>{board.title}</button>
  {/each}
  <button type="button" class="new" data-testid="board-new" onclick={onnew}><Plus size={12} strokeWidth={2} />New board</button>
</div>

<style>
  .boards {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-input);
    font-size: var(--ui-text-xs);
    letter-spacing: -0.01em;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }

  button:hover {
    color: var(--ui-text);
  }

  button.on {
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent);
  }

  button:focus {
    outline: none;
  }

  button:focus-visible {
    outline: 1px solid var(--ui-accent);
    outline-offset: -1px;
  }

  .new {
    color: var(--ui-text-3, var(--ui-text-2));
  }
</style>
