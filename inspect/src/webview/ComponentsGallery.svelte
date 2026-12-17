<script lang="ts">
  import type { ComponentRow } from '../host/component-list';
  import { folderGroups, keyOfComponent } from './components';
  import { placesLabel } from './design-groups';

  type Props = { rows: ComponentRow[]; onfocus: (row: ComponentRow) => void };

  let { rows, onfocus }: Props = $props();

  const groups = $derived(folderGroups(rows));
</script>

{#if rows.length}
  <section data-testid="component-library">
    <h4>Components <span class="count" data-testid="component-library-count">{rows.length}</span></h4>
    {#each groups as group (group.folder)}
      <div class="folder" data-testid="component-folder">
        <h5>{group.folder}</h5>
        <div class="grid">
          {#each group.rows as row (keyOfComponent(row))}
            <button type="button" class="card" data-testid="component-card" data-name={row.name} title={row.file} onclick={() => onfocus(row)}>
              <span class="name">{row.name}</span>
              <span class="uses">{placesLabel(row.uses)}</span>
            </button>
          {/each}
        </div>
      </div>
    {/each}
  </section>
{/if}

<style>
  h4 {
    margin: 0 0 12px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  h5 {
    margin: 0 0 6px;
    color: var(--ui-text-3);
    font-family: var(--ui-mono);
    font-size: var(--ui-text-xs);
    font-weight: 400;
  }

  .count,
  .uses {
    color: var(--ui-text-3);
    font-weight: 400;
  }

  .folder + .folder {
    margin-top: 16px;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    gap: 8px;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    padding: 12px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .card:hover {
    background: var(--ui-input-hover);
  }

  .card:focus-visible {
    outline: 2px solid var(--ui-accent);
  }

  .name {
    overflow: hidden;
    font-family: var(--ui-mono);
    font-size: var(--ui-text-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .uses {
    font-size: var(--ui-text-xs);
  }
</style>
