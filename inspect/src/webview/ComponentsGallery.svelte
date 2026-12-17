<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import type { ComponentRow } from '../host/component-list';
  import { Indicator, indicatorOf, slidesOf, stepOf } from './component-carousel';
  import type { ComponentPreviews } from './component-previews.svelte';
  import type { PropValue } from './prop-controls';
  import { folderGroups, keyOfComponent } from './components';
  import { placesLabel } from './design-groups';

  type Props = { rows: ComponentRow[]; onfocus: (row: ComponentRow, props?: Record<string, PropValue>) => void; previews: ComponentPreviews };

  let { rows, onfocus, previews }: Props = $props();

  const NEXT = 1;
  const PREVIOUS = -1;
  const ARROW_STEP: Record<string, number> = { ArrowRight: NEXT, ArrowLeft: PREVIOUS };

  let positions = $state<Record<string, number>>({});

  function whenSeen(node: HTMLElement, seen: () => void) {
    if (typeof IntersectionObserver === 'undefined') {
      seen();
      return;
    }
    const watcher = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && (seen(), watcher.disconnect()));
    watcher.observe(node);

    return { destroy: () => watcher.disconnect() };
  }

  function go(row: ComponentRow, delta: number) {
    const slides = slidesOf(previews.variantsOf(row));
    const to = stepOf(positions[keyOfComponent(row)] ?? 0, delta, slides.length);
    positions[keyOfComponent(row)] = to;
    const variant = slides[to]?.variant;
    variant && previews.wantVariant(row, variant);
  }

  function arrow(event: KeyboardEvent, row: ComponentRow) {
    const delta = ARROW_STEP[event.key];
    if (delta === undefined || !previews.variantsOf(row).length) {
      return;
    }
    event.preventDefault();
    go(row, delta);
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
            {@const slides = slidesOf(previews.variantsOf(row))}
            {@const at = slides.length ? (positions[keyOfComponent(row)] ?? 0) : 0}
            {@const variant = slides[at]?.variant ?? null}
            {@const png = variant ? previews.variantPng(row, variant) : previews.pngOf(row)}
            {@const broken = variant ? previews.variantFailed(row, variant) : previews.failed(row)}
            {@const position = indicatorOf(at, slides.length)}
            <div class="cell">
              <button type="button" class="card" data-testid="component-card" data-name={row.name} title={row.file} onclick={() => onfocus(row, variant?.props)} onkeydown={(event) => arrow(event, row)} use:whenSeen={() => previews.want(row)}>
                <span class="preview" data-testid="component-preview">
                  {#if png}
                    <img src={png} alt="" />
                  {:else if broken}
                    <span class="initial">{row.name.charAt(0)}</span>
                  {:else}
                    <span class="skeleton" data-testid="component-skeleton"></span>
                  {/if}
                </span>
                <span class="name">{row.name}</span>
                <span class="uses">{placesLabel(row.uses)}</span>
              </button>
              {#if slides.length}
                <div class="controls">
                  <button type="button" class="chevron" data-side="left" data-testid="component-previous" aria-label="Previous variant" onclick={() => go(row, PREVIOUS)}><ChevronLeft size={16} /></button>
                  <button type="button" class="chevron" data-side="right" data-testid="component-next" aria-label="Next variant" onclick={() => go(row, NEXT)}><ChevronRight size={16} /></button>
                  {#if position.kind === Indicator.Dots}
                    <span class="dots" data-testid="component-dots">
                      {#each slides as slide, index (slide.key)}
                        <span class="dot" data-testid="component-dot" aria-current={index === at}></span>
                      {/each}
                    </span>
                  {:else}
                    <span class="position" data-testid="component-position">{position.text}</span>
                  {/if}
                </div>
              {/if}
            </div>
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

  .cell {
    position: relative;
    display: flex;
    min-width: 0;
  }

  .card {
    display: flex;
    flex: 1;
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

  .controls {
    position: absolute;
    inset: 8px 8px auto;
    aspect-ratio: 4 / 3;
    pointer-events: none;
  }

  .chevron {
    position: absolute;
    top: 50%;
    display: grid;
    place-items: center;
    width: 20px;
    height: 24px;
    padding: 0;
    border: 0;
    background: none;
    color: #1c1c1e;
    filter: drop-shadow(0 0 2px rgb(255 255 255 / 0.9)) drop-shadow(0 1px 2px rgb(0 0 0 / 0.45));
    opacity: 0;
    transform: translateY(-50%);
    cursor: pointer;
    pointer-events: auto;
  }

  .chevron[data-side='left'] {
    left: 2px;
  }

  .chevron[data-side='right'] {
    right: 2px;
  }

  .cell:hover .chevron,
  .cell:focus-within .chevron,
  .chevron:focus-visible {
    opacity: 1;
  }

  @media (hover: none) {
    .chevron {
      opacity: 1;
    }
  }

  .dots {
    position: absolute;
    bottom: 4px;
    left: 0;
    right: 0;
    display: flex;
    justify-content: center;
    gap: 4px;
    filter: drop-shadow(0 0 2px rgb(255 255 255 / 0.9)) drop-shadow(0 1px 1px rgb(0 0 0 / 0.35));
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    background: #1c1c1e;
    opacity: 0.25;
  }

  .dot[aria-current='true'] {
    opacity: 0.9;
  }

  .position {
    position: absolute;
    bottom: 3px;
    left: 50%;
    color: #1c1c1e;
    font-size: var(--ui-text-xs);
    font-weight: 600;
    text-shadow: 0 0 3px rgb(255 255 255 / 0.9), 0 1px 2px rgb(0 0 0 / 0.35);
    transform: translateX(-50%);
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
