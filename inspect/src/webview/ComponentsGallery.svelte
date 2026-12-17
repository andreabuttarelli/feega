<script lang="ts">
  import type { ComponentRow } from '../host/component-list';
  import { folderGroups, keyOfComponent } from './components';
  import type { ComponentPreviews } from './component-previews.svelte';
  import { placesLabel } from './design-groups';

  type Props = { rows: ComponentRow[]; onfocus: (row: ComponentRow) => void; previews: ComponentPreviews };

  let { rows, onfocus, previews }: Props = $props();

  function whenSeen(node: HTMLElement, seen: () => void) {
    if (typeof IntersectionObserver === 'undefined') {
      seen();
      return;
    }
    const watcher = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && (seen(), watcher.disconnect()));
    watcher.observe(node);

    return { destroy: () => watcher.disconnect() };
  }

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
            {@const png = previews.pngOf(row)}
            <button type="button" class="card" data-testid="component-card" data-name={row.name} title={row.file} onclick={() => onfocus(row)} use:whenSeen={() => previews.want(row)}>
              <span class="preview" data-testid="component-preview">
                {#if png}
                  <img src={png} alt="" />
                {:else if previews.failed(row)}
                  <span class="initial">{row.name.charAt(0)}</span>
                {:else}
                  <span class="skeleton" data-testid="component-skeleton"></span>
                {/if}
              </span>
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
    grid-template-columns: repeat(auto-fill, minmax(176px, 1fr));
    gap: 8px;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    padding: 8px;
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

  .preview {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    padding: 12%;
    aspect-ratio: 4 / 3;
    overflow: hidden;
    border-radius: var(--ui-radius-sm);
    background: #e4e4e4;
  }

  .preview img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .initial {
    color: #8a8a8e;
    font-size: 28px;
    font-weight: 600;
  }

  .skeleton {
    width: 100%;
    height: 100%;
    background: linear-gradient(90deg, #d6d6d6, #e4e4e4, #d6d6d6);
    background-size: 200% 100%;
    animation: shimmer 1.4s linear infinite;
  }

  @keyframes shimmer {
    to {
      background-position: -200% 0;
    }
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
