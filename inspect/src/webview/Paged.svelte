<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
    import { FALLBACK_COLUMNS, isGrid, pageSizeOf, type Section } from './design-groups';

  type Props = { items: T[]; section: Section; resetKey?: string; children: Snippet<[T[]]> };

  let { items, section, resetKey = '', children }: Props = $props();

  let wrapper = $state<HTMLElement>();
  let columns = $state(FALLBACK_COLUMNS);

  const size = $derived(pageSizeOf(section, columns));
  let pages = $state(1);
  const shown = $derived(size * pages);

  const remaining = $derived(Math.max(items.length - shown, 0));

  $effect.pre(() => {
    resetKey;
    pages = 1;
  });

  const RESOLVED_TRACK = /^[\d.]+px$/;
  const trackCount = (grid: Element) => getComputedStyle(grid).gridTemplateColumns.split(' ').filter((track) => RESOLVED_TRACK.test(track)).length;

  $effect(() => {
    const grid = isGrid(section) ? wrapper?.querySelector('[data-paged-grid]') : null;
    if (!grid) {
      return;
    }

    const measure = () => (columns = trackCount(grid) || FALLBACK_COLUMNS);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(measure);
    observer.observe(grid);

    return () => observer.disconnect();
  });
</script>

<div class="paged" bind:this={wrapper}>
  {@render children(items.slice(0, shown))}
</div>
{#if remaining > 0}
  <div class="more">
    <button type="button" class="quiet" data-testid="see-more" onclick={() => (pages += 1)}>See more ({remaining})</button>
  </div>
{/if}

<style>
  .paged {
    display: contents;
  }

  .more {
    display: flex;
    justify-content: center;
    margin-top: 16px;
  }

  .quiet {
    display: inline-flex;
    align-items: center;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .quiet:hover {
    background: var(--ui-input-hover);
  }
</style>
