<script lang="ts">
  import { paintValue } from './css-value';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Moon from '@lucide/svelte/icons/moon';
  import Sun from '@lucide/svelte/icons/sun';
  import X from '@lucide/svelte/icons/x';
  import { ANY_COLLECTION, type CollectionChoice } from '../../../packages/library/src/collections';
  import { measured, previewSize, type PreviewSize } from '../../../packages/library/src/live-preview';
  import type { LibraryEntry } from '../messages';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { LIBRARY_DRAG_TYPE, LibraryTab, LibraryTheme, PAGE_WIDTH_PX, PREVIEW_RATIO, TABS, TIERS, Tier, VIEWPORTS, gridFrame, collectionOptions, liveFrame, scaleFor, templateUrl, visible } from './library';

  type Props = { items: LibraryEntry[]; canInsert: boolean; oninsert: (id: string) => void; onlink: (url: string) => void; onclose: () => void };

  let { items, canInsert, oninsert, onlink, onclose }: Props = $props();

  const PRO_TIER = 'pro';
  const PAGE_CATEGORY = 'page';
  const PAGE_HINT = 'Use it from New page';
  const MIN_WIDTH_PX = 320;
  const THEMES = [
    { value: LibraryTheme.Light, label: 'Light preview', icon: Sun },
    { value: LibraryTheme.Dark, label: 'Dark preview', icon: Moon }
  ];

  let kind = $state(LibraryTab.Sections);
  let query = $state('');
  let collection = $state<CollectionChoice>(ANY_COLLECTION);
  let tier = $state(Tier.All);
  let theme = $state(LibraryTheme.Light);
  let cardWidth = $state(0);
  let openId = $state<string | null>(null);
  let width = $state(PAGE_WIDTH_PX);
  let stageWidth = $state(0);
  let stageHeight = $state(0);
  let sizes = $state<Record<string, PreviewSize>>({});

  const DETAIL_KEY = 'detail';
  const frames = new Map<HTMLIFrameElement, string>();

  const shown = $derived(visible(items, { kind, query, collection, tier }));
  const collections = $derived(collectionOptions(items, { kind, query, collection, tier }));
  const scale = $derived(scaleFor(cardWidth));
  const open = $derived(items.find((item) => item.id === openId) ?? null);
  const fit = $derived(stageWidth ? Math.min(1, stageWidth / width) : 1);

  function drag(e: DragEvent, item: LibraryEntry) {
    e.dataTransfer?.setData(LIBRARY_DRAG_TYPE, item.id);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'copy';
    }
  }

  function back() {
    if (open) {
      openId = null;
      return;
    }
    onclose();
  }

  function sized(frame: HTMLIFrameElement, key: string) {
    frames.set(frame, key);
    const measure = () => {
      const doc = frame.contentDocument;
      if (!doc?.body) {
        return;
      }
      const size = measured(doc);
      doc.documentElement.style.background = size.background;
      sizes[key] = size;
    };
    frame.addEventListener('load', measure);

    return {
      update: (next: string) => frames.set(frame, next),
      destroy: () => {
        frames.delete(frame);
        frame.removeEventListener('load', measure);
      }
    };
  }

  function onMessage(event: MessageEvent) {
    const size = previewSize(event.data);
    if (!size) {
      return;
    }

    for (const [frame, key] of frames) {
      if (frame.contentWindow === event.source) {
        sizes[key] = size;
      }
    }
  }

  function show(id: string) {
    openId = id;
    width = PAGE_WIDTH_PX;
  }
</script>

{#snippet insertButton(item: LibraryEntry)}
  {#if item.category === PAGE_CATEGORY}
    <span class="hint">{PAGE_HINT}</span>
  {:else}
    <button type="button" class="insert" data-testid="library-insert" disabled={!canInsert} title={canInsert ? 'Insert after the selection' : 'Select an element first'} onclick={() => oninsert(item.id)}>Insert</button>
  {/if}
{/snippet}

{#snippet themes()}
  <div class="segmented" role="group" aria-label="Preview theme">
    {#each THEMES as t (t.value)}
      {@const Icon = t.icon}
      <button type="button" class="icon" class:on={theme === t.value} aria-pressed={theme === t.value} aria-label={t.label} title={t.label} data-theme-choice={t.value} onclick={() => (theme = t.value)}><Icon size={14} /></button>
    {/each}
  </div>
{/snippet}

<svelte:window onmessage={onMessage} />


<Dialog label="Library" testid="library" size={DialogSize.Large} onescape={back} {onclose}>
  <header>
    {#if open}
      <button type="button" class="icon" aria-label="Back to the Library" data-testid="library-back" onclick={() => (openId = null)}><ArrowLeft size={15} /></button>
      <h2>{open.name}</h2>
      {#if open.tier === PRO_TIER}<span class="badge pro">Teams</span>{:else}<span class="badge">Free</span>{/if}
    {:else}
      <h2>Library</h2>
      <input type="search" placeholder="Search sections, components, pages" aria-label="Search the library" data-testid="library-search" spellcheck="false" bind:value={query} />
    {/if}
    <button type="button" class="icon close" aria-label="Close Library" data-testid="library-close" onclick={onclose}><X size={15} /></button>
  </header>

  {#if open}
    <div class="detail" data-testid="library-detail" data-id={open.id}>
      <div class="controls">
        <div class="segmented" role="group" aria-label="Viewport">
          {#each VIEWPORTS as v (v.label)}
            <button type="button" class:on={width === v.width} aria-pressed={width === v.width} data-testid={`library-viewport-${v.label.toLowerCase()}`} onclick={() => (width = v.width)}>{v.label}</button>
          {/each}
        </div>
        <label class="width">Width <input type="number" min={MIN_WIDTH_PX} max={PAGE_WIDTH_PX * 2} step="10" data-testid="library-width" bind:value={width} /> px</label>
        {@render themes()}
        <button type="button" class="action" data-testid="library-full" onclick={() => onlink(templateUrl(open.id))}>Open full screen</button>
        <span class="end">{@render insertButton(open)}</span>
      </div>
      {#if open.description}<p class="description">{open.description}</p>{/if}
      <div class="stage" bind:clientWidth={stageWidth} bind:clientHeight={stageHeight}>
        <iframe title={open.name} {...liveFrame(open, theme)} use:sized={DETAIL_KEY} data-testid="library-live" style={`background:${paintValue(sizes[DETAIL_KEY]?.background ?? '')};left:${Math.max(0, (stageWidth - width) / 2)}px;width:${width}px;height:${stageHeight / fit}px;transform:scale(${fit})`}></iframe>
      </div>
    </div>
  {:else}
    <div class="filters">
      <div class="filter">
        <span class="label">Kind</span>
        <div class="segmented" role="tablist" aria-label="Kind">
          {#each TABS as t (t.id)}
            <button type="button" role="tab" class:on={!query.trim() && kind === t.id} aria-selected={!query.trim() && kind === t.id} data-testid={`library-tab-${t.id}`} onclick={() => ((kind = t.id), (query = ''))}>{t.label}</button>
          {/each}
        </div>
      </div>
      <div class="filter">
        <span class="label">Collection</span>
        <select class="choice" bind:value={collection} aria-label="Collection" data-testid="library-collection">
          {#each collections as c (c.id)}
            <option value={c.id}>{c.label} ({c.count})</option>
          {/each}
        </select>
      </div>
      <div class="filter">
        <span class="label">Plan</span>
        <div class="segmented" role="group" aria-label="Plan">
          {#each TIERS as t (t.id)}
            <button type="button" class:on={tier === t.id} aria-pressed={tier === t.id} data-testid={`library-tier-${t.id}`} onclick={() => (tier = t.id)}>{t.label}</button>
          {/each}
        </div>
      </div>
      {@render themes()}
      <span class="count">{shown.length} {shown.length === 1 ? 'item' : 'items'}</span>
    </div>

    <ul class="grid">
      {#each shown as item (item.id)}
        {@const box = gridFrame(sizes[item.id])}
        <li class="card" data-testid="library-item" data-id={item.id} data-locked={item.tier === PRO_TIER} draggable={item.category !== PAGE_CATEGORY} ondragstart={(e) => drag(e, item)}>
          <button type="button" class="thumb" aria-label={`Open ${item.name}`} data-testid="library-open" bind:clientWidth={cardWidth} style={`aspect-ratio:${PREVIEW_RATIO};background:${paintValue(sizes[item.id]?.background ?? '')}`} onclick={() => show(item.id)}>
            <iframe title={item.name} loading="lazy" tabindex="-1" {...liveFrame(item, theme)} use:sized={item.id} style={`top:${box.top * scale}px;width:${PAGE_WIDTH_PX}px;height:${box.height}px;transform:scale(${scale})`}></iframe>
          </button>
          <div class="meta">
            <span class="name" title={item.description}>{item.name}</span>
            {#if item.tier === PRO_TIER}<span class="badge pro" data-testid="library-locked">Teams</span>{:else}<span class="badge">Free</span>{/if}
            <span class="end">{@render insertButton(item)}</span>
          </div>
        </li>
      {:else}
        <li class="empty">Nothing matches these filters.</li>
      {/each}
    </ul>
  {/if}
</Dialog>

<style>
  header,
  .controls,
  .filters,
  .filter,
  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ui-space-2);
  }

  header {
    flex-wrap: nowrap;
    gap: var(--ui-space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--ui-text-lg, 15px);
    font-weight: 600;
    text-transform: capitalize;
  }

  header input[type='search'] {
    flex: 1;
    min-width: 0;
    max-width: 480px;
    height: 28px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover {
    background: var(--ui-input);
  }

  .close,
  .end {
    margin-left: auto;
  }

  .filters {
    gap: var(--ui-space-4) var(--ui-space-6);
  }

  .filter {
    gap: var(--ui-space-3);
  }

  .controls {
    gap: var(--ui-space-4);
  }

  .label,
  .count,
  .hint,
  .description,
  .width {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .description {
    margin: 0;
  }

  .count {
    margin-left: auto;
  }

  .segmented {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    padding: 2px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .segmented button {
    padding: 4px 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-transform: capitalize;
    cursor: pointer;
  }

  .segmented button.icon {
    display: inline-flex;
    align-items: center;
    padding: 4px 6px;
  }

  .choice {
    height: 24px;
    padding: 0 6px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
  }

  .segmented button.on {
    background: var(--ui-panel);
    color: var(--ui-text);
  }

  .width {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
  }

  .width input {
    width: 64px;
    height: 24px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .grid {
    display: grid;
    flex: 1;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 180px), 1fr));
    gap: var(--ui-space-8) var(--ui-space-6);
    min-height: 0;
    margin: 0;
    padding: 2px;
    overflow-y: auto;
    list-style: none;
    align-content: start;
  }

  .card {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--ui-space-3);
    min-width: 0;
  }

  .card .meta {
    flex-wrap: nowrap;
    height: 28px;
  }

  .thumb {
    position: relative;
    display: block;
    width: 100%;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    box-shadow: 0 0 0 1px var(--ui-divider);
    cursor: pointer;
  }

  .thumb:hover,
  .thumb:focus-visible {
    box-shadow: 0 0 0 2px var(--ui-accent);
  }

  .card iframe {
    position: absolute;
    top: 0;
    left: 0;
    border: 0;
    transform-origin: 0 0;
    pointer-events: none;
  }

  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-transform: capitalize;
  }

  .badge {
    flex: none;
    padding: 0 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .badge.pro {
    background: var(--ui-accent);
    color: #fff;
  }

  .insert,
  .action {
    height: 26px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .insert {
    background: var(--ui-text);
    color: var(--ui-panel);
  }

  .action {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .insert:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .detail {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--ui-space-5);
    min-height: 0;
  }

  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    box-shadow: 0 0 0 1px var(--ui-divider);
  }

  .stage iframe {
    position: absolute;
    top: 0;
    border: 0;
    background: #fff;
    transform-origin: 0 0;
  }

  .empty {
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }
</style>
