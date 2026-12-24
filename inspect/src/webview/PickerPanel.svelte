<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { ComponentRow } from '../host/component-list';
  import type { LibraryEntry } from '../messages';
  import { keyOfComponent } from './components';
  import { COMPONENT_DRAG, matchingRows } from './component-picker';
  import type { ComponentPreviews } from './component-previews.svelte';
  import { LIBRARY_DRAG_TYPE, LibraryTheme, PAGE_HEIGHT_PX, PAGE_WIDTH_PX, liveFrame, pickable, scaleFor } from './library';
  import { PickKind } from './picker';
  import PickCard from './PickCard.svelte';

  type Props = { kind: PickKind; library: LibraryEntry[]; rows: ComponentRow[]; previews: ComponentPreviews; waiting: string | null; onlibrary: (item: LibraryEntry) => void; oncomponent: (row: ComponentRow) => void; oncancel: () => void };

  let { kind, library, rows, previews, waiting, onlibrary, oncomponent, oncancel }: Props = $props();

  const PRO_TIER = 'pro';

  let query = $state('');

  const entries = $derived(pickable(library, query));
  const found = $derived(matchingRows(rows, query));
  const label = $derived(kind === PickKind.Library ? 'library' : 'components');
  const empty = $derived(kind === PickKind.Library ? entries.length === 0 : found.length === 0);

  $effect(() => {
    kind === PickKind.Component && found.forEach((row) => previews.want(row));
  });
</script>

<section class="panel" aria-label={label} data-testid="picker-panel" data-kind={kind}>
  <header>
    <h2>{label}</h2>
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
        <PickCard name={item.name} tag={item.tier === PRO_TIER ? 'pro' : undefined} dragType={LIBRARY_DRAG_TYPE} dragData={item.id} testid="picker-card" onpick={() => onlibrary(item)}>
          {#snippet thumb(width)}
            <iframe title={item.name} loading="lazy" tabindex="-1" {...liveFrame(item, LibraryTheme.Light)} style={`width:${PAGE_WIDTH_PX}px;height:${PAGE_HEIGHT_PX}px;transform:scale(${scaleFor(width)})`}></iframe>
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

  h2 {
    margin: 0;
    padding: 0 6px;
    color: var(--ui-text);
    font-size: 16px;
    font-weight: 600;
  }

  input {
    height: 48px;
    padding: 0 18px;
    border: 0;
    border-radius: 24px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 14px;
  }

  input:focus {
    outline: 2px solid var(--ui-accent);
  }

  .waiting {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    height: 48px;
    padding: 0 8px 0 18px;
    border-radius: 24px;
    background: var(--ui-orange);
    color: #fff;
    font-size: 14px;
  }

  .waiting span {
    flex: 1;
  }

  .waiting button {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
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

  iframe {
    position: absolute;
    top: 0;
    left: 0;
    border: 0;
    transform-origin: 0 0;
    pointer-events: none;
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
    font-size: 28px;
    text-transform: uppercase;
  }

  .none {
    margin: 0;
    padding: 12px 6px;
    color: var(--ui-text-3);
    font-size: 13px;
  }
</style>
