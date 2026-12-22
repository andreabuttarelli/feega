<script lang="ts">
  import type { ComponentRow } from '../host/component-list';
  import { matchingRows } from './component-picker';

  type Props = { rows: ComponentRow[]; onpick: (row: ComponentRow) => void };

  let { rows, onpick }: Props = $props();

  let query = $state('');

  const shown = $derived(matchingRows(rows, query));
</script>

<div class="picker" data-testid="board-component-picker">
  <!-- svelte-ignore a11y_autofocus -->
  <input type="text" placeholder="Search components" aria-label="Search components" data-testid="board-component-search" autofocus bind:value={query} />
  <div class="list" role="listbox" aria-label="Components">
    {#each shown as row (`${row.file}#${row.name}`)}
      <button type="button" role="option" aria-selected="false" class="row" data-testid="board-component-option" data-name={row.name} onclick={() => onpick(row)}>
        <span class="name">{row.name}</span>
        <span class="file">{row.file}</span>
      </button>
    {:else}
      <p class="none" data-testid="board-component-none">{rows.length === 0 ? 'No components found in this project.' : 'No component matches.'}</p>
    {/each}
  </div>
</div>

<style>
  .picker {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 280px;
    padding: 6px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, transparent), 0 4px 18px color-mix(in srgb, #000 12%, transparent);
  }

  input {
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-accent);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .list {
    display: flex;
    flex-direction: column;
    max-height: 280px;
    overflow-y: auto;
  }

  .picker .row {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1px;
    width: auto;
    height: auto;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
    cursor: pointer;
  }

  .picker .row:hover {
    background: var(--ui-input);
  }

  .file {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .none {
    margin: 0;
    padding: 8px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }
</style>
