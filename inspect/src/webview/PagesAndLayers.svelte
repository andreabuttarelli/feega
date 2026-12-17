<script lang="ts">
  import type { Snippet } from 'svelte';
  import { DEFAULT_PAGES_SHARE, clampShare } from './split';

  type Props = { share: number; onshare: (share: number) => void; pages: Snippet; layersTree: Snippet };

  let { share, onshare, pages, layersTree }: Props = $props();

  let height = $state(0);
  let drag = $state<{ y: number; share: number } | null>(null);

  const pagesPx = $derived(Math.round(clampShare(share, height) * height));

  const move = (e: PointerEvent) => {
    if (drag === null) {
      return;
    }

    onshare(clampShare(drag.share + (e.clientY - drag.y) / height, height));
  };
</script>

<div class="split" bind:clientHeight={height} data-testid="pages-layers">
  <section class="pages" aria-label="Pages" style={`height: ${pagesPx}px`} data-testid="pages-section">{@render pages()}</section>
  <span
    class="handle"
    class:on={drag !== null}
    role="separator"
    aria-orientation="horizontal"
    aria-label="Resize Pages"
    title="Drag to resize, double-click to reset"
    data-testid="pages-handle"
    onpointerdown={(e) => ((e.currentTarget as HTMLElement).setPointerCapture(e.pointerId), (drag = { y: e.clientY, share }))}
    onpointermove={move}
    onpointerup={() => (drag = null)}
    ondblclick={() => onshare(DEFAULT_PAGES_SHARE)}
  ></span>
  <section class="layers-section" aria-label="Layers" data-testid="layers-section">{@render layersTree()}</section>
</div>

<style>
  .split {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .pages,
  .layers-section {
    min-height: 0;
    overflow: hidden auto;
  }

  .pages {
    flex: none;
  }

  .pages :global(.tree-row) {
    height: 24px;
  }

  .layers-section {
    flex: 1 1 0;
  }

  .handle {
    position: relative;
    flex: none;
    height: 5px;
    border-top: 1px solid var(--ui-divider);
    cursor: row-resize;
  }

  .handle:hover,
  .handle.on {
    background: var(--ui-accent);
  }
</style>
