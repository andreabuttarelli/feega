<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { Drop } from '../view-places';
  import { evened, isSplit, pulled, rectsOf, type Layout, type Pane, type PaneRect } from './pane-layout';
  import { tabDrag } from './work-tabs.svelte';

  type Props = {
    layout: Layout;
    lead: string;
    narrow: boolean;
    holds: (tab: string) => boolean;
    strip: Snippet<[Pane, boolean]>;
    stage: Snippet;
    body: Snippet<[string]>;
    over: Snippet;
    onlayout: (next: Layout) => void;
    onfocus: (pane: string) => void;
    onplace: (tab: string, pane: string, drop: Drop) => void;
    canplace: (tab: string, pane: string, drop: Drop) => boolean;
  };

  type Edge = { id: string; stacked: boolean; x: number; y: number; length: number; from: number; span: number };

  let { layout, lead, narrow, holds, strip, stage, body, over, onlayout, onfocus, onplace, canplace }: Props = $props();

  const EDGE_SHARE = 0.25;
  const KEY_STEP = 0.05;
  const KEY_MOVES: Record<string, number> = { ArrowLeft: -KEY_STEP, ArrowUp: -KEY_STEP, ArrowRight: KEY_STEP, ArrowDown: KEY_STEP };
  const PREVIEW: Record<Drop, Pick<PaneRect, 'x' | 'y' | 'w' | 'h'>> = {
    [Drop.Left]: { x: 0, y: 0, w: 0.5, h: 1 },
    [Drop.Right]: { x: 0.5, y: 0, w: 0.5, h: 1 },
    [Drop.Above]: { x: 0, y: 0, w: 1, h: 0.5 },
    [Drop.Below]: { x: 0, y: 0.5, w: 1, h: 0.5 },
    [Drop.Middle]: { x: 0, y: 0, w: 1, h: 1 }
  };

  let area = $state<HTMLElement | null>(null);
  let held = $state.raw<Layout | null>(null);
  let pulling = $state<Edge | null>(null);
  let aim = $state<{ pane: string; drop: Drop } | null>(null);
  let mounted = $state.raw<string[]>([]);

  const now = $derived(held ?? layout);
  const split = $derived(isSplit(now));
  const rects = $derived(rectsOf(now));
  const leadRect = $derived(rects.find((one) => one.pane.shown === lead) ?? rects[0]);
  const shown = $derived(rects.map((one) => one.pane.shown).filter((tab) => tab !== lead || !holds(tab)));
  const waiting = $derived(narrow ? mounted.filter((tab) => !shown.includes(tab) && tab !== lead && rects[0].pane.tabs.includes(tab)) : []);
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

        return { id: pane.id, stacked: true, x: from, y, length: column.size, from: top, span: pane.size + column.panes[row + 1].size };
      });
      x += column.size;

      return next ? [...rows, { id: column.id, stacked: false, x, y: 0, length: 1, from, span: column.size + next.size }] : rows;
    });
  });

  const frame = ({ x, y, w, h }: Pick<PaneRect, 'x' | 'y' | 'w' | 'h'>) => `--x:${x};--y:${y};--w:${w};--h:${h}`;
  const rectOf = (tab: string) => rects.find((one) => one.pane.shown === tab);

  function grab(event: PointerEvent, edge: Edge) {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    pulling = edge;
  }

  function pull(event: PointerEvent) {
    if (!pulling || !area) {
      return;
    }
    const box = area.getBoundingClientRect();
    const at = pulling.stacked ? (event.clientY - box.top) / box.height : (event.clientX - box.left) / box.width;
    held = pulled(now, pulling.id, (at - pulling.from) / pulling.span);
  }

  function release() {
    held && onlayout(held);
    held = null;
    pulling = null;
  }

  function nudge(event: KeyboardEvent, edge: Edge) {
    if (event.key === 'Enter') {
      onlayout(evened(layout, edge.id));
      return;
    }
    const step = KEY_MOVES[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    onlayout(pulled(layout, edge.id, ((edge.stacked ? edge.y : edge.x) - edge.from) / edge.span + step));
  }

  function dropAt(event: DragEvent): Drop {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    const near = [
      { drop: Drop.Left, far: x },
      { drop: Drop.Right, far: 1 - x },
      { drop: Drop.Above, far: y },
      { drop: Drop.Below, far: 1 - y }
    ].sort((one, other) => one.far - other.far)[0];

    return near.far < EDGE_SHARE ? near.drop : Drop.Middle;
  }

  function hover(event: DragEvent, pane: string) {
    const drop = dropAt(event);
    const open = tabDrag.id !== null && canplace(tabDrag.id, pane, drop);
    if (open) {
      event.preventDefault();
    }
    if (aim?.pane !== pane || aim.drop !== drop || !open) {
      aim = open ? { pane, drop } : null;
    }
  }

  function dropped(event: DragEvent) {
    event.preventDefault();
    tabDrag.id && aim && onplace(tabDrag.id, aim.pane, aim.drop);
    aim = null;
    tabDrag.id = null;
  }

  const focus = (pane: string) => split && layout.focus !== pane && onfocus(pane);
</script>

<section class="view-area" class:pulling={pulling !== null} class:stacked={pulling?.stacked} bind:this={area} data-testid="view-area" style="--over-x:{leadRect.x + leadRect.w / 2};--over-y:{1 - leadRect.y - leadRect.h}">
  {#each rects as one (one.pane.id)}
    <div class="strip" class:under={one.y > 0} role="presentation" data-testid="view-strip" data-pane={one.pane.id} style={frame(one)} onpointerdowncapture={() => focus(one.pane.id)}>
      {@render strip(one.pane, one.y === 0 && one.pane === now.columns[now.columns.length - 1].panes[0])}
    </div>
  {/each}
  <section class="chat-stage" class:under={leadRect.y > 0} role="presentation" data-testid="chat-stage" style={frame(leadRect)} onpointerdowncapture={() => focus(leadRect.pane.id)}>{@render stage()}</section>
  {#each bodies as tab (tab)}
    {@const rect = rectOf(tab)}
    <div class="view-body" class:under={(rect?.y ?? 0) > 0} role="presentation" hidden={!rect} data-testid="view-body" data-tab={tab} style={rect ? frame(rect) : undefined} onpointerdowncapture={() => rect && focus(rect.pane.id)}>{@render body(tab)}</div>
  {/each}
  {#each edges as edge (edge.id)}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
      class="edge"
      class:row={edge.stacked}
      class:held={pulling?.id === edge.id}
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
      ondblclick={() => onlayout(evened(layout, edge.id))}
      onkeydown={(event) => nudge(event, edge)}
    ></div>
  {/each}
  {#if pulling}<div class="cover"></div>{/if}
  {@render over()}
  {#if tabDrag.id !== null && !narrow}
    {#each rects as one (one.pane.id)}
      <div class="zone" class:under={one.y > 0} role="presentation" data-testid="view-drop" data-pane={one.pane.id} style={frame(one)} ondragover={(event) => hover(event, one.pane.id)} ondragleave={() => (aim = null)} ondrop={dropped}>
        {#if aim?.pane === one.pane.id}<span class="aim" data-testid="view-aim" data-drop={aim.drop} style={frame(PREVIEW[aim.drop])}></span>{/if}
      </div>
    {/each}
  {/if}
</section>

<style>
  .view-area {
    --pad: calc(var(--sh-gap) / 2);
    position: relative;
    grid-column: 2;
    grid-row: 1 / -1;
    min-width: 0;
    min-height: 0;
    margin: 0 var(--pad) var(--pad);
  }

  .strip,
  .chat-stage,
  .view-body,
  .zone {
    --head: calc(var(--sh-h32) + 2 * var(--sh-gap));
    position: absolute;
  }

  .under {
    --head: calc(var(--sh-h32) + 1.5 * var(--sh-gap));
  }

  .strip {
    top: calc(var(--y) * 100%);
    left: calc(var(--x) * 100%);
    width: calc(var(--w) * 100%);
    height: var(--head);
  }

  .strip > :global(.bar[data-testid='tab-bar']) {
    margin-inline: var(--pad);
  }

  .strip.under > :global(.bar[data-testid='tab-bar']) {
    margin-top: var(--pad);
  }

  .chat-stage,
  .view-body,
  .zone {
    top: calc(var(--y) * 100% + var(--head));
    left: calc(var(--x) * 100% + var(--pad));
    width: calc(var(--w) * 100% - 2 * var(--pad));
    height: calc(var(--h) * 100% - var(--head) - var(--pad));
    overflow: hidden;
    border-radius: var(--sh-r-pane);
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
    top: calc(var(--sh-h32) + 2 * var(--sh-gap));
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

  .pulling {
    cursor: col-resize;
  }

  .pulling.stacked {
    cursor: row-resize;
  }

  .cover {
    position: absolute;
    z-index: 28;
    inset: 0;
  }
</style>
