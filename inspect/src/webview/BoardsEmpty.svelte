<script lang="ts">
  import { newBoard } from './boards-state.svelte';

  const TITLE = 'No boards yet';
  const LINE = 'A free canvas next to your app for ideas, references, app views and posters';
</script>

<div class="empty" data-testid="boards-empty">
  <h2 class="title">{TITLE}</h2>
  <p class="line">{LINE}</p>
  <button type="button" class="start" data-testid="board-new-empty" onclick={() => void newBoard()}>New board</button>
</div>

<style>
  .empty {
    position: absolute;
    top: 50%;
    left: 50%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    width: min(360px, calc(100% - 32px));
    text-align: center;
    transform: translate(-50%, -50%);
  }

  .title {
    margin: 0;
    color: var(--ui-text);
    font-size: var(--ui-text-xl);
    font-weight: 600;
  }

  .line {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    line-height: 1.5;
  }

  .start {
    margin-top: 6px;
    padding: 7px 16px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-sm);
    font-weight: 500;
    cursor: pointer;
  }

  .start:hover {
    filter: brightness(1.1);
  }
</style>
