<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { Tabs } from 'bits-ui';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { Edge, dragged, edgesOf, stepTo } from './tab-scroll';

  type Props = { class?: string; children: Snippet };

  let { class: klass = '', children }: Props = $props();

  const PRIMARY_BUTTON = 0;
  const ACTIVE_TAB = '[data-state="active"]';

  let list = $state<HTMLElement | null>(null);
  let edges = $state<Record<Edge, boolean>>({ [Edge.Start]: false, [Edge.End]: false });
  let grab: { x: number; scroll: number; moved: boolean } | null = null;

  const measure = () => list && (edges = edgesOf(list));

  const spans = () => [...(list?.children ?? [])].map((tab) => ({ left: (tab as HTMLElement).offsetLeft, right: (tab as HTMLElement).offsetLeft + (tab as HTMLElement).offsetWidth }));

  const step = (edge: Edge) => list?.scrollTo({ left: stepTo(spans(), list.scrollLeft, list.clientWidth, edge), behavior: 'smooth' });

  function revealActive() {
    const tab = list?.querySelector<HTMLElement>(ACTIVE_TAB);
    if (!list || !tab) {
      return;
    }
    if (tab.offsetLeft < list.scrollLeft) {
      list.scrollLeft = tab.offsetLeft;
    } else if (tab.offsetLeft + tab.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = tab.offsetLeft + tab.offsetWidth - list.clientWidth;
    }
  }

  function press(e: MouseEvent) {
    if (e.button !== PRIMARY_BUTTON || !list) {
      return;
    }
    e.preventDefault();
    grab = { x: e.clientX, scroll: list.scrollLeft, moved: false };
  }

  function drag(e: MouseEvent) {
    if (!grab || !list) {
      return;
    }
    if (!grab.moved && !dragged(grab.x, e.clientX)) {
      return;
    }
    grab.moved = true;
    list.scrollLeft = grab.scroll - (e.clientX - grab.x);
  }

  const release = () => {
    if (grab && !grab.moved) {
      grab = null;
    }
  };

  function swallowDragClick(e: MouseEvent) {
    if (!grab?.moved) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    grab = null;
  }

  function wheel(e: WheelEvent) {
    if (!list || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) {
      return;
    }
    list.scrollLeft += e.deltaY;
    e.preventDefault();
  }

  onMount(() => {
    if (!list) {
      return;
    }
    const resize = new ResizeObserver(measure);
    const mutate = new MutationObserver(() => (revealActive(), measure()));
    resize.observe(list);
    mutate.observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state'] });
    revealActive();
    measure();

    return () => (resize.disconnect(), mutate.disconnect());
  });
</script>

<svelte:window onmousemove={drag} onmouseup={release} />

<div class="scroll-tabs">
  {#if edges[Edge.Start]}<button type="button" class="chev start" aria-label="Scroll tabs left" data-testid="tabs-left" onclick={() => step(Edge.Start)}><ChevronLeft size={14} /></button>{/if}
  <Tabs.List bind:ref={list} class={`${klass} scrolling`} onscroll={measure} onmousedown={press} onclickcapture={swallowDragClick} onwheel={wheel}>
    {@render children()}
  </Tabs.List>
  {#if edges[Edge.End]}<button type="button" class="chev end" aria-label="Scroll tabs right" data-testid="tabs-right" onclick={() => step(Edge.End)}><ChevronRight size={14} /></button>{/if}
</div>

<style>
  .scroll-tabs {
    position: relative;
    min-width: 0;
  }

  .scroll-tabs :global(.scrolling) {
    overflow-x: auto;
    scrollbar-width: none;
    cursor: grab;
    user-select: none;
  }

  .scroll-tabs :global(.scrolling)::-webkit-scrollbar {
    display: none;
  }

  .scroll-tabs :global(.scrolling .tab) {
    flex: 1 0 0;
    min-width: max-content;
    white-space: nowrap;
  }

  .chev {
    position: absolute;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    width: 26px;
    height: 42px;
    padding: 0;
    border: 0;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .chev:hover {
    color: var(--ui-text);
  }

  .start {
    left: 0;
    justify-content: flex-start;
    padding-left: 4px;
    background: linear-gradient(to right, var(--ui-panel) 55%, transparent);
  }

  .end {
    right: 0;
    justify-content: flex-end;
    padding-right: 4px;
    background: linear-gradient(to left, var(--ui-panel) 55%, transparent);
  }
</style>
