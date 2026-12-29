<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { ComponentRow } from '../host/component-list';
  import type { LibraryEntry } from '../messages';
  import { keyOfComponent } from './components';
  import { COMPONENT_DRAG, matchingRows } from './component-picker';
  import type { ComponentPreviews } from './component-previews.svelte';
  import { LIBRARY_DRAG_TYPE, pickable } from './library';
  import LibraryThumb from './LibraryThumb.svelte';
  import { AddTab } from './layers-strip.svelte';
  import { PickKind } from './picker';
  import PickCard from './PickCard.svelte';

  type Props = { tab: AddTab; ontab: (tab: AddTab) => void; onclose: () => void; library: LibraryEntry[]; rows: ComponentRow[]; previews: ComponentPreviews; waiting: string | null; onlibrary: (item: LibraryEntry) => void; oncomponent: (row: ComponentRow) => void; oncancel: () => void };

  let { tab, ontab, onclose, library, rows, previews, waiting, onlibrary, oncomponent, oncancel }: Props = $props();

  const PRO_TIER = 'pro';

  let query = $state('');

  const entries = $derived(pickable(library, query));
  const found = $derived(matchingRows(rows, query));
  const kind = $derived(tab === AddTab.Library ? PickKind.Library : PickKind.Component);
  const TABS = [AddTab.Yours, AddTab.Library];
  const label = $derived(tab === AddTab.Library ? 'library' : 'yours');
  const empty = $derived(kind === PickKind.Library ? entries.length === 0 : found.length === 0);

  $effect(() => {
    kind === PickKind.Component && found.forEach((row) => previews.want(row));
  });
</script>

<section class="panel" aria-label="add" data-testid="picker-panel" data-kind={kind}>
  <header>
    <div class="head">
      <div class="tabs" role="tablist">
        {#each TABS as one (one)}
          <button type="button" role="tab" class:on={tab === one} aria-selected={tab === one} data-testid="add-tab-{one}" onclick={() => ontab(one)}>{one}</button>
        {/each}
      </div>
      <button type="button" class="close" aria-label="close" data-testid="add-close" onclick={onclose}><X size={16} /></button>
    </div>
    <input type="search" placeholder="search {label}" aria-label="search {label}" data-testid="picker-search" spellcheck="false" bind:value={query} />
  </header>

  {#if waiting}
    <div class="waiting" role="status" data-testid="picker-waiting">
      <span>tap where {waiting} goes</span>
      <button type="button" aria-label="cancel" data-testid="picker-cancel" onclick={oncancel}><X size={16} /></button>
    </div>
  {/if}

  <div class="grid" role="list">
    {#if kind === PickKind.Library}
      {#each entries as item (item.id)}
        <PickCard name={item.name} tag={item.tier === PRO_TIER ? 'teams' : undefined} dragType={LIBRARY_DRAG_TYPE} dragData={item.id} testid="picker-card" onpick={() => onlibrary(item)}>
          {#snippet thumb(width)}
            <LibraryThumb {item} {width} />
          {/snippet}
        </PickCard>
      {/each}
    {:else}
      {#each found as row (keyOfComponent(row))}
        {@const picture = previews.pngOf(row)}
        <PickCard name={row.name} dragType={COMPONENT_DRAG} dragData={JSON.stringify({ file: row.file, name: row.name })} testid="picker-card" onpick={() => oncomponent(row)}>
          {#snippet thumb()}
            {#if picture}<img src={picture} alt={row.name} />{:else}<span class="blank">{row.name.slice(0, 1)}</span>{/if}
          {/snippet}
        </PickCard>
      {/each}
    {/if}
  </div>

  {#if empty}<p class="none" data-testid="picker-none">{query.trim() ? 'nothing matches' : 'nothing here yet'}</p>{/if}
</section>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 336px;
    min-height: 0;
    padding: 14px;
    overflow: hidden;
    border-radius: 26px;
    background: var(--ui-panel);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.45);
    pointer-events: auto;
  }

  header {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 10px;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .tabs {
    display: flex;
    flex: 1;
    gap: 4px;
    padding: 4px;
    border-radius: 24px;
    background: var(--ui-input);
  }

  .tabs button {
    flex: 1;
    height: var(--sh-h40);
    border: 0;
    border-radius: 20px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t14);
    cursor: pointer;
  }

  .tabs button.on {
    background: var(--sh-hover);
    color: #fff;
  }

  .close {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h40);
    height: var(--sh-h40);
    border: 0;
    border-radius: 20px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    cursor: pointer;
  }

  input {
    height: var(--sh-h48);
    padding: 0 18px;
    border: 0;
    border-radius: 24px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t14);
  }

  input:focus {
    outline: 2px solid var(--ui-accent);
  }

  .waiting {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    height: var(--sh-h48);
    padding: 0 8px 0 18px;
    border-radius: 24px;
    background: var(--ui-orange);
    color: #fff;
    font-size: var(--sh-t14);
  }

  .waiting span {
    flex: 1;
  }

  .waiting button {
    display: grid;
    place-items: center;
    width: var(--sh-h34);
    height: var(--sh-h34);
    border: 0;
    border-radius: 17px;
    background: rgb(255 255 255 / 0.2);
    color: #fff;
    cursor: pointer;
  }

  .grid {
    display: grid;
    flex: 1;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    grid-auto-rows: max-content;
    gap: 10px;
    min-height: 0;
    overflow: auto;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .blank {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    background: var(--ui-input-hover);
    color: var(--ui-text-3);
    font-size: var(--sh-t28);
    text-transform: uppercase;
  }

  .none {
    margin: 0;
    padding: 12px 6px;
    color: var(--ui-text-3);
    font-size: var(--sh-t13);
  }
</style>
