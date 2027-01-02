<script lang="ts">
  import { chatPanels } from './chat-panels-state.svelte';
  import { untrack, type Snippet } from 'svelte';
  import { Drop } from '../view-places';
  import { evened, isSplit, openViews, pulled, rectsOf, type Layout, type PaneRect, type Views } from './pane-layout';
  import { tabDrag } from './work-tabs.svelte';

  type Props = {
    layout: Layout;
    views: Views;
    keeps: string[];
    lead: string;
    headed: boolean;
    holds: (tab: string) => boolean;
    strip: Snippet;
    head: Snippet<[string]>;
    stage: Snippet;
    body: Snippet<[string]>;
    over: Snippet;
    onlayout: (next: Layout) => void;
    onfocus: (tab: string) => void;
    onplace: (tab: string, beside: string, drop: Drop) => void;
    canplace: (tab: string, beside: string, drop: Drop) => boolean;
    inert?: boolean;
  };

  type Edge = { tab: string; stacked: boolean; x: number; y: number; length: number; from: number; span: number };

  let { layout, views, keeps, lead, headed, holds, strip, head, stage, body, over, onlayout, onfocus, onplace, canplace, inert = false }: Props = $props();

  const KEY_STEP = 0.05;
  const KEY_MOVES: Record<string, number> = { ArrowLeft: -KEY_STEP, ArrowUp: -KEY_STEP, ArrowRight: KEY_STEP, ArrowDown: KEY_STEP };
  const PREVIEW: Record<Drop, Pick<PaneRect, 'x' | 'y' | 'w' | 'h'>> = {
    [Drop.Left]: { x: 0, y: 0, w: 0.5, h: 1 },
    [Drop.Right]: { x: 0.5, y: 0, w: 0.5, h: 1 },
    [Drop.Above]: { x: 0, y: 0, w: 1, h: 0.5 },
    [Drop.Below]: { x: 0, y: 0.5, w: 1, h: 0.5 }
  };

  let frames = $state<HTMLElement | null>(null);
  let held = $state.raw<Layout | null>(null);
  let pulling = $state.raw<Edge | null>(null);
  let aim = $state.raw<{ tab: string; drop: Drop } | null>(null);
  let mounted = $state.raw<string[]>([]);

  const now = $derived(held ? openViews(held) : views);
  const split = $derived(isSplit(now));
  const rects = $derived(rectsOf(now));
  const leadRect = $derived(rects.find((one) => one.tab === lead) ?? rects[0]);
  const shown = $derived(rects.map((one) => one.tab).filter((tab) => tab !== lead || !holds(tab)));
  const waiting = $derived(mounted.filter((tab) => keeps.includes(tab) && !shown.includes(tab) && tab !== lead));
  const bodies = $derived([...shown, ...waiting]);

  $effect.pre(() => {
    const next = bodies;
    untrack(() => next.join() !== mounted.join() && (mounted = next));
  });

  const edges = $derived.by((): Edge[] => {
    let x = 0;

    return now.columns.flatMap((column, at) => {
      const from = x;
      const next = now.columns[at + 1];
      let y = 0;
      const rows = column.panes.slice(0, -1).map((pane, row) => {
        const top = y;
        y += pane.size;

        return { tab: pane.tab, stacked: true, x: from, y, length: column.size, from: top, span: pane.size + column.panes[row + 1].size };
      });
      x += column.size;

      return next ? [...rows, { tab: column.panes[0].tab, stacked: false, x, y: 0, length: 1, from, span: column.size + next.size }] : rows;
    });
  });

  const frame = ({ x, y, w, h }: Pick<PaneRect, 'x' | 'y' | 'w' | 'h'>) => `--x:${x};--y:${y};--w:${w};--h:${h}`;
  const rectOf = (tab: string) => rects.find((one) => one.tab === tab);

  function grab(event: PointerEvent, edge: Edge) {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    pulling = edge;
  }

  function pull(event: PointerEvent) {
    if (!pulling || !frames) {
      return;
    }
    const box = frames.getBoundingClientRect();
    const at = pulling.stacked ? (event.clientY - box.top) / box.height : (event.clientX - box.left) / box.width;
    held = pulled(layout, pulling.tab, pulling.stacked, (at - pulling.from) / pulling.span);
  }

  function release() {
    held && onlayout(held);
    held = null;
    pulling = null;
  }

  function nudge(event: KeyboardEvent, { tab, stacked, x, y, from, span }: Edge) {
    if (event.key === 'Enter') {
      onlayout(evened(layout, tab, stacked));
      return;
    }
    const step = KEY_MOVES[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    onlayout(pulled(layout, tab, stacked, ((stacked ? y : x) - from) / span + step));
  }

  function dropAt(event: DragEvent): Drop {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;

    return [
      { drop: Drop.Left, far: x },
      { drop: Drop.Right, far: 1 - x },
      { drop: Drop.Above, far: y },
      { drop: Drop.Below, far: 1 - y }
    ].sort((one, other) => one.far - other.far)[0].drop;
  }

  function hover(event: DragEvent, tab: string) {
    const drop = dropAt(event);
    const open = tabDrag.id !== null && canplace(tabDrag.id, tab, drop);
    if (open) {
      event.preventDefault();
    }
    if (aim?.tab !== tab || aim.drop !== drop || !open) {
      aim = open ? { tab, drop } : null;
    }
  }

  function dropped(event: DragEvent) {
    event.preventDefault();
    tabDrag.id && aim && onplace(tabDrag.id, aim.tab, aim.drop);
    aim = null;
    tabDrag.id = null;
  }

  const focus = (tab: string) => split && views.focus !== tab && onfocus(tab);
</script>

<section style:--dock-l="{chatPanels.insets.left}px" style:--dock-r="{chatPanels.insets.right}px" class="view-area" data-testid="view-area" inert={inert ? true : undefined}>
  <div class="strip" data-testid="view-strip">{@render strip()}</div>
  <div class="frames" class:headed bind:this={frames} style="--over-x:{leadRect.x + leadRect.w / 2};--over-y:{1 - leadRect.y - leadRect.h}">
    {#if headed}
      {#each rects as one (one.tab)}
        <div class="head" role="presentation" style={frame(one)} onpointerdowncapture={() => focus(one.tab)}>{@render head(one.tab)}</div>
      {/each}
    {/if}
    <section class="chat-stage" role="presentation" data-testid="chat-stage" style={frame(leadRect)} onpointerdowncapture={() => focus(leadRect.tab)}>{@render stage()}</section>
    {#each bodies as tab (tab)}
      {@const rect = rectOf(tab)}
      <div class="view-body" role="presentation" hidden={!rect} data-testid="view-body" data-tab={tab} style={rect ? frame(rect) : undefined} onpointerdowncapture={() => rect && focus(tab)}>{@render body(tab)}</div>
    {/each}
    {#each edges as edge (`${edge.tab}-${edge.stacked}`)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div
        class="edge"
        class:row={edge.stacked}
        class:held={pulling?.tab === edge.tab && pulling.stacked === edge.stacked}
        role="separator"
        tabindex="0"
        aria-orientation={edge.stacked ? 'horizontal' : 'vertical'}
        aria-label="Resize views"
        data-testid="view-edge"
        style="--x:{edge.x};--y:{edge.y};--l:{edge.length}"
        onpointerdown={(event) => grab(event, edge)}
        onpointermove={pull}
        onpointerup={release}
        onpointercancel={release}
        ondblclick={() => onlayout(evened(layout, edge.tab, edge.stacked))}
        onkeydown={(event) => nudge(event, edge)}
      ></div>
    {/each}
    {#if pulling}<div class="cover"></div>{/if}
    {@render over()}
    {#if tabDrag.id !== null}
      {#each rects as one (one.tab)}
        <div class="zone" role="presentation" data-testid="view-drop" data-tab={one.tab} style={frame(one)} ondragover={(event) => hover(event, one.tab)} ondragleave={() => (aim = null)} ondrop={dropped}>
          {#if aim?.tab === one.tab}<span class="aim" data-testid="view-aim" data-drop={aim.drop} style={frame(PREVIEW[aim.drop])}></span>{/if}
        </div>
      {/each}
    {/if}
  </div>
</section>

<style>
  .view-area {
    --pad: calc(var(--sh-gap) / 2);
    position: relative;
    grid-column: 2;
    grid-row: 1 / -1;
    min-width: 0;
    min-height: 0;
    margin: 0 calc(var(--pad) + var(--dock-r, 0px)) var(--pad) calc(var(--pad) + var(--dock-l, 0px));
  }

  .strip {
    height: var(--strip, calc(var(--sh-h32) + 2 * var(--sh-gap)));
  }

  .strip > :global(.bar[data-testid='tab-bar']) {
    margin-inline: var(--pad);
  }

  .frames {
    --head: 0px;
    position: absolute;
    inset: calc(var(--strip, calc(var(--sh-h32) + 2 * var(--sh-gap))) - var(--pad)) 0 0;
  }

  .frames.headed {
    --head: 36px;
  }

  .head,
  .chat-stage,
  .view-body,
  .zone {
    position: absolute;
    top: calc(var(--y) * 100% + var(--pad));
    left: calc(var(--x) * 100% + var(--pad));
    width: calc(var(--w) * 100% - 2 * var(--pad));
    height: calc(var(--h) * 100% - 2 * var(--pad));
    overflow: hidden;
    border-radius: var(--sh-r-pane);
  }

  .head {
    z-index: 2;
    height: var(--head);
    border-radius: var(--sh-r-pane) var(--sh-r-pane) 0 0;
    background: var(--sh-card);
  }

  .head:has(:global([aria-expanded='true'])) {
    z-index: 61;
  }

  .chat-stage,
  .view-body {
    top: calc(var(--y) * 100% + var(--pad) + var(--head));
    height: calc(var(--h) * 100% - 2 * var(--pad) - var(--head));
  }

  .headed > :is(.chat-stage, .view-body) {
    border-radius: 0 0 var(--sh-r-pane) var(--sh-r-pane);
  }

  .chat-stage {
    z-index: 0;
    background: var(--cl-stage);
  }

  .view-body {
    z-index: 1;
  }

  .view-body[hidden] {
    display: none;
  }

  .zone {
    z-index: 60;
  }

  .aim {
    position: absolute;
    top: calc(var(--y) * 100%);
    left: calc(var(--x) * 100%);
    width: calc(var(--w) * 100%);
    height: calc(var(--h) * 100%);
    box-sizing: border-box;
    border: 1.5px solid var(--ui-accent);
    border-radius: var(--sh-r-pane);
    background: color-mix(in srgb, var(--ui-accent) 24%, transparent);
    pointer-events: none;
  }

  .edge {
    position: absolute;
    z-index: 29;
    top: var(--pad);
    bottom: var(--pad);
    left: calc(var(--x) * 100% - var(--pad));
    width: var(--sh-gap);
    border-radius: var(--pad);
    outline: none;
    cursor: col-resize;
    touch-action: none;
  }

  .edge.row {
    top: calc(var(--y) * 100% - var(--pad));
    bottom: auto;
    left: calc(var(--x) * 100% + var(--pad));
    width: calc(var(--l) * 100% - 2 * var(--pad));
    height: var(--sh-gap);
    cursor: row-resize;
  }

  .edge:hover,
  .edge:focus-visible,
  .edge.held {
    background: color-mix(in srgb, var(--ui-accent) 35%, transparent);
  }

  .cover {
    position: absolute;
    z-index: 28;
    inset: 0;
  }
</style>
