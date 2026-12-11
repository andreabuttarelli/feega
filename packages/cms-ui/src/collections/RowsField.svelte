<script lang="ts">
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import type { Row } from '@feega/md-collections/types';
  import { addRow, dropRow, moveRow, setCell } from './model';

  type Props = { rows: Row[]; onchange: (rows: Row[]) => void };

  let { rows, onchange }: Props = $props();
</script>

<div class="rows">
  {#each rows as row, at (at)}
    <div class="row" data-testid="row">
      <div class="cells">
        {#each Object.entries(row) as [key, cell] (key)}
          <label class="cell">
            <span>{key}</span>
            <input data-cell={key} type={typeof cell === 'number' ? 'number' : 'text'} value={cell ?? ''} oninput={(e) => onchange(setCell(rows, at, key, e.currentTarget.value))} />
          </label>
        {/each}
      </div>
      <div class="tools">
        <button type="button" aria-label="Move up" data-testid="row-up" disabled={at === 0} onclick={() => onchange(moveRow(rows, at, -1))}><ArrowUp size={13} /></button>
        <button type="button" aria-label="Move down" data-testid="row-down" disabled={at === rows.length - 1} onclick={() => onchange(moveRow(rows, at, 1))}><ArrowDown size={13} /></button>
        <button type="button" aria-label="Remove" data-testid="row-remove" onclick={() => onchange(dropRow(rows, at))}><X size={13} /></button>
      </div>
    </div>
  {/each}
  <button type="button" class="add" data-testid="row-add" onclick={() => onchange(addRow(rows))}><Plus size={13} />Add</button>
</div>

<style>
  .rows {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .row {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg);
  }

  .cells {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    flex: 1;
    gap: 8px 12px;
    min-width: 0;
  }

  .cell {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .cell span {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  input {
    box-sizing: border-box;
    width: 100%;
    min-height: 28px;
    padding: 5px 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-md);
  }

  input:focus {
    outline: 0;
    border-color: var(--ui-accent);
  }

  .tools {
    display: flex;
    flex: none;
    gap: 2px;
  }

  .tools button,
  .add {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 24px;
    min-width: 24px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .tools button:hover:not(:disabled),
  .add:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .tools button:disabled {
    opacity: 0.3;
    cursor: default;
  }

  .add {
    align-self: flex-start;
    padding: 0 12px;
    background: var(--ui-input);
  }
</style>
