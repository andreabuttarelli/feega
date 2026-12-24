<script lang="ts">
  import { onMount } from 'svelte';
  import { litAlong, litFrom, type Lit } from '../flow-map/lit';
  import { CARD_W, PICTURE_H } from '../flow-map/layout';
  import { Mark, StateKind, type FlowMapData, type MapEdge, type MapScreen, type Placement } from '../flow-map/types';
  import { LinkKind } from '../host/route-links';
  import { anchorOf } from './flow-anchors';
  import { THUMB_WIDTH } from './canvas-capture';
  import type { SnapAnchor } from './canvas-snaps';
  import { fitView, panBy, wheelOf, zoomAround, percentOf, type CanvasView, type Viewport } from './canvas-view';

  type Snapped = { url: string; height: number; anchors: SnapAnchor[] };
  type Props = { map: FlowMapData | null; snaps: Record<string, Snapped>; onopen: (route: string) => void; path?: string[] | null };

  let { map, snaps, onopen, path = null }: Props = $props();

  const SHOWN_STATES = 4;
  const COL_FAR = 9999;
  const SCALE = CARD_W / THUMB_WIDTH;
  const DRAG_SLOP = 4;
  const FAR_SCALE = 0.45;
  const MARK_TEXT: Record<Mark, string | null> = { [Mark.Changed]: 'changed', [Mark.Unseen]: 'never opened', [Mark.DeadEnd]: 'we did not find a way on', [Mark.Unreachable]: 'we did not find a link in' };
  const TAG_MARKS = new Set([Mark.Changed]);
  const HIDDEN_MARKS = new Set([Mark.Unseen]);

  let box = $state<HTMLDivElement | null>(null);
  let viewport = $state<Viewport>({ w: 0, h: 0 });
  let view = $state<CanvasView>({ scale: 1, x: 0, y: 0 });
  let fitted = $state('');
  let entryOn = $state<string | null>(null);
  let hovered = $state<MapEdge | null>(null);
  let filter = $state<Mark | null>(null);
  let drag: { x: number; y: number; moved: boolean } | null = null;

  const spots = $derived(new Map<string, Placement>((map?.layout.placements ?? []).map((one) => [one.id, one])));
  const drawn = $derived(new Set((map?.layout.arrows ?? []).map((arrow) => arrow.id)));
  const drawnEdges = $derived((map?.edges ?? []).filter((edge) => drawn.has(edge.id)));
  const lit = $derived<Lit | null>(path && path.length > 0 ? litAlong(path, drawnEdges) : entryOn && map ? litFrom(entryOn, drawnEdges) : null);
  const edgeById = $derived(new Map((map?.edges ?? []).map((edge) => [edge.id, edge])));

  type Start = { head: string; dot: { x: number; y: number }; ring: { x: number; y: number; w: number; h: number }; d: string };

  const HEAD = 9;
  const OUT = 28;
  const LANE_STEP = 9;
  const LANES = 8;

  function routeOf(dot: { x: number; y: number }, from: Placement['box'], to: Placement['box'], lane: number): { x: number; y: number }[] {
    const slot = (lane % LANES) * LANE_STEP;
    const targetY = to.y + PICTURE_H / 2;
    const rightOf = to.x >= from.x + from.w;
    const toRight = rightOf || (to.x + to.w > from.x && dot.x > from.x + from.w / 2);

    if (rightOf) {
      const gap = to.x - OUT - slot;

      return [dot, { x: from.x + from.w + OUT + slot, y: dot.y }, { x: gap, y: dot.y }, { x: gap, y: targetY }, { x: to.x, y: targetY }];
    }
    if (toRight) {
      const edge = Math.max(from.x + from.w, to.x + to.w) + OUT + slot;

      return [dot, { x: edge, y: dot.y }, { x: edge, y: targetY }, { x: to.x + to.w, y: targetY }];
    }
    const edge = Math.min(from.x, to.x) - OUT - slot;

    return [dot, { x: edge, y: dot.y }, { x: edge, y: targetY }, { x: to.x, y: targetY }];
  }

  function headOf(points: { x: number; y: number }[]): string {
    const end = points[points.length - 1];
    const before = points[points.length - 2] ?? end;
    const angle = Math.atan2(end.y - before.y, end.x - before.x);
    const side = (turn: number) => `${end.x - HEAD * Math.cos(angle + turn)},${end.y - HEAD * Math.sin(angle + turn)}`;

    return `${end.x},${end.y} ${side(0.45)} ${side(-0.45)}`;
  }

  const starts = $derived.by(() => {
    const found = new Map<string, Start>();
    let lane = 0;
    for (const arrow of map?.layout.arrows ?? []) {
      const edge = edgeById.get(arrow.id);
      const spot = edge ? spots.get(edge.from) : undefined;
      const anchors = edge ? snaps[edge.from]?.anchors : undefined;
      if (!edge || !spot || !anchors || edge.kind === 'redirect') {
        continue;
      }
      const hit = anchorOf({ file: edge.file, line: edge.line, col: COL_FAR, kind: LinkKind.Attribute, path: edge.path }, anchors);
      const ring = hit && hit.y * SCALE + hit.h * SCALE <= PICTURE_H ? { x: spot.box.x + hit.x * SCALE, y: spot.box.y + hit.y * SCALE, w: Math.max(hit.w * SCALE, 6), h: Math.max(hit.h * SCALE, 6) } : null;
      if (!ring) {
        continue;
      }
      const target = spots.get(edge.to);
      if (!target) {
        continue;
      }
      const dot = { x: ring.x + ring.w, y: ring.y + ring.h / 2 };
      const points = routeOf(dot, spot.box, target.box, lane++);
      found.set(arrow.id, { head: headOf(points), dot, ring, d: `M ${points.map((point) => `${point.x} ${point.y}`).join(' L ')}` });
    }

    return found;
  });
  const statesTotal = $derived((map?.screens ?? []).reduce((sum, screen) => sum + screen.states.length + screen.moreStates, 0));

  const countOf = (mark: Mark) => (map?.screens ?? []).filter((screen) => screen.marks.includes(mark)).length;
  const withMark = $derived(filter === null ? null : new Set((map?.screens ?? []).filter((screen) => screen.marks.includes(filter!)).map((screen) => screen.route)));
  const dimmed = (id: string) => (lit !== null && !lit.nodes.has(id)) || (withMark !== null && !withMark.has(id) && !id.startsWith('in:'));
  const toggle = (mark: Mark) => (filter = filter === mark ? null : mark);

  function chips(screen: MapScreen): { text: string; hot: boolean }[] {
    const named = screen.states.slice(0, SHOWN_STATES).map((state) => ({ text: state.text, hot: state.kind === StateKind.Error || state.kind === StateKind.NotFound || state.kind === StateKind.Limit }));
    const rest = screen.states.length - named.length + screen.moreStates;

    return rest > 0 ? [...named, { text: `${rest} more ${rest === 1 ? 'state' : 'states'}`, hot: false }] : named;
  }

  const sourceOf = (state: MapScreen['states'][number]) => `${state.file}:${state.line}`;
  const edgeText = (edge: MapEdge) => `${edge.kind} in ${edge.file}:${edge.line}${edge.text ? ` · ${edge.text}` : ''}${edge.count > 1 ? ` · ${edge.count} places` : ''}${edge.shared > 1 ? ` · on ${edge.shared} screens` : ''}`;

  const OPEN_MARGIN = 60;

  function openingView(): CanvasView {
    const first = (map?.layout.placements ?? []).filter((one) => !one.id.startsWith('in:')).sort((a, b) => a.box.x - b.box.x || a.box.y - b.box.y)[0];

    return first ? { scale: 1, x: OPEN_MARGIN - first.box.x, y: OPEN_MARGIN - first.box.y + 30 } : fitView({ x: 0, y: 0, width: map!.layout.width, height: map!.layout.height }, viewport);
  }

  function measure() {
    if (!box) {
      return;
    }
    viewport = { w: box.clientWidth, h: box.clientHeight };
    const key = `${map?.project}|${map?.layout.width}x${map?.layout.height}`;
    if (map && fitted !== key && viewport.w > 0) {
      fitted = key;
      view = openingView();
    }
  }

  onMount(() => {
    measure();
    const watch = new ResizeObserver(measure);
    box && watch.observe(box);

    return () => watch.disconnect();
  });

  $effect(() => {
    map;
    measure();
  });

  function wheel(event: WheelEvent) {
    event.preventDefault();
    const action = wheelOf(event);
    const rect = box!.getBoundingClientRect();
    view = action.kind === 'zoom' ? zoomAround(view, action.factor, { x: event.clientX - rect.left, y: event.clientY - rect.top }) : panBy(view, action.dx, action.dy);
  }

  function down(event: PointerEvent) {
    drag = { x: event.clientX, y: event.clientY, moved: false };
  }

  function move(event: PointerEvent) {
    if (!drag) {
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const started = !drag.moved && Math.hypot(dx, dy) > DRAG_SLOP;
    started && box!.setPointerCapture(event.pointerId);
    drag.moved = drag.moved || started;
    drag.moved && (view = panBy(view, dx, dy));
    drag = { ...drag, x: event.clientX, y: event.clientY };
  }

  function up() {
    drag = null;
  }

  function pickEntry(id: string) {
    entryOn = entryOn === id ? null : id;
  }

  const fit = () => map && (view = fitView({ x: 0, y: 0, width: map.layout.width, height: map.layout.height }, viewport));
  const step = (factor: number) => (view = zoomAround(view, factor, { x: viewport.w / 2, y: viewport.h / 2 }));
</script>

<div class="map" bind:this={box} data-testid="flow-map" onwheel={wheel} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} role="application" aria-label="Map of the whole app">
  {#if map && map.note}
    <p class="note">{map.note}</p>
  {:else if map}
    <div class="world" style:transform={`translate(${view.x}px, ${view.y}px) scale(${view.scale})`} style:width={`${map.layout.width}px`} style:height={`${map.layout.height}px`}>
      <h1>{map.project}</h1>
      <p class="sub">{map.entries.length} {map.entries.length === 1 ? 'way' : 'ways'} in, {map.screens.length} screens, {statesTotal} states found in the code</p>

      <svg width={map.layout.width} height={map.layout.height}>
        {#each map.layout.arrows as arrow (arrow.id)}
          {@const on = lit?.strong.has(arrow.id)}
          {@const side = lit?.weak.has(arrow.id)}
          {@const start = starts.get(arrow.id)}
          {#if !start}<path d={arrow.d} class:on class:side class:far={view.scale >= FAR_SCALE} class:dim={lit !== null && !on && !side} />{/if}
          <path d={arrow.d} class="hit" role="presentation" onpointerenter={() => (hovered = edgeById.get(arrow.id) ?? null)} onpointerleave={() => (hovered = null)} onclick={() => (hovered = edgeById.get(arrow.id) ?? null)}><title>{edgeById.has(arrow.id) ? edgeText(edgeById.get(arrow.id)!) : ''}</title></path>
        {/each}
      </svg>

      {#each map.layout.columns as column (column.x)}
        <div class="col" style:left={`${column.x}px`}>{column.title}</div>
      {/each}

      {#each map.entries as entry (entry.id)}
        {@const spot = spots.get(entry.id)}
        {#if spot}
          <button class="entry" class:picked={entryOn === entry.id} class:dim={dimmed(entry.id)} style:left={`${spot.box.x}px`} style:top={`${spot.box.y}px`} style:width={`${spot.box.w}px`} style:height={`${spot.box.h}px`} onclick={() => pickEntry(entry.id)} data-testid="map-entry">
            <b>{entry.title}</b>
            <small>{entry.note}</small>
          </button>
        {/if}
      {/each}

      {#each map.screens as screen (screen.route)}
        {@const spot = spots.get(screen.route)}
        {#if spot}
          <div class="node" class:dim={dimmed(screen.route)} style:left={`${spot.box.x}px`} style:top={`${spot.box.y}px`} style:width={`${CARD_W}px`} data-testid="map-screen" data-route={screen.route}>
            <button class="shot" style:height={`${PICTURE_H}px`} onclick={() => onopen(screen.route)} aria-label={`Open ${screen.title}`}>
              {#if snaps[screen.route] && !screen.gated}
                <img src={snaps[screen.route].url} alt="" loading="lazy" draggable="false" />
              {:else}
                <span class="calm">{screen.gated ? 'needs a sign in' : ''}</span>
              {/if}
            </button>
            {#each screen.marks.filter((mark) => TAG_MARKS.has(mark)) as mark (mark)}
              <span class="tag">{MARK_TEXT[mark]}</span>
            {/each}
            <b class="title">{screen.title}</b>
            <small class="path">{screen.route}</small>
            {#each screen.marks.filter((mark) => !TAG_MARKS.has(mark) && !HIDDEN_MARKS.has(mark)) as mark (mark)}
              <small class="quiet">{MARK_TEXT[mark]}</small>
            {/each}
            <div class="chips">
              {#each chips(screen) as chip}
                <span class:hot={chip.hot} title={screen.states.find((state) => state.text === chip.text) ? sourceOf(screen.states.find((state) => state.text === chip.text)!) : ''}>{chip.text}</span>
              {/each}
            </div>
          </div>
        {/if}
      {/each}
      <svg class="over" width={map.layout.width} height={map.layout.height}>
        {#each map.layout.arrows.filter((arrow) => !starts.has(arrow.id)) as arrow (arrow.id)}
          <circle class="hollow" cx={arrow.points[0].x} cy={arrow.points[0].y} r="3.5" />
        {/each}
        {#each [...starts] as [id, start] (id)}
          <path d={start.d} class="blue" class:on={lit?.strong.has(id)} class:dim={lit !== null && !lit.strong.has(id) && !lit.weak.has(id)} />
          <rect class="ring" x={start.ring.x} y={start.ring.y} width={start.ring.w} height={start.ring.h} rx="2" />
          <polygon class="head" points={start.head} />
          <circle class="dotstart" cx={start.dot.x} cy={start.dot.y} r="3.5" />
        {/each}
      </svg>
    </div>

    <div class="dock">
      {#if countOf(Mark.Changed) > 0}<button class="pill" class:on={filter === Mark.Changed} onclick={() => toggle(Mark.Changed)}>changed <em>{countOf(Mark.Changed)}</em></button>{/if}
      {#if countOf(Mark.Unseen) > 0}<button class="pill" class:on={filter === Mark.Unseen} onclick={() => toggle(Mark.Unseen)}>never opened <em class="hot">{countOf(Mark.Unseen)}</em></button>{/if}
      <button onclick={fit} aria-label="Fit the map">fit</button>
      <button onclick={() => step(1 / 1.25)} aria-label="Zoom out">−</button>
      <span class="zoom">{percentOf(view.scale)}</span>
      <button onclick={() => step(1.25)} aria-label="Zoom in">+</button>
    </div>
    <p class="caption">{hovered ? edgeText(hovered) : path && path.length > 0 ? 'the recorded path' : entryOn ? 'click the way in again to show everything' : 'pick a way in to light its paths'}</p>
  {:else}
    <p class="note">Reading the project</p>
  {/if}
</div>

<style>
  .map {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #0e0e0e;
    background-image: radial-gradient(#222 1.2px, transparent 1.3px);
    background-size: 28px 28px;
    color: #f1efe9;
    touch-action: none;
    cursor: grab;
    user-select: none;
  }
  .world {
    position: absolute;
    left: 0;
    top: 0;
    transform-origin: 0 0;
  }
  h1 {
    position: absolute;
    left: 40px;
    top: 10px;
    margin: 0;
    font-size: 48px;
    font-weight: 500;
    letter-spacing: -0.045em;
  }
  .sub {
    position: absolute;
    left: 42px;
    top: 68px;
    margin: 0;
    color: #a09b92;
    font-size: 17px;
  }
  svg {
    position: absolute;
    inset: 0;
    fill: none;
    pointer-events: none;
  }
  svg path {
    stroke: #4a4742;
    stroke-width: 2;
  }
  svg path.on {
    stroke: #ff5100;
    stroke-width: 3;
  }
  svg path.side {
    stroke: #ff5100;
    stroke-width: 1.5;
    opacity: 0.4;
  }
  svg path.dim {
    opacity: 0.18;
  }
  svg.over {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
  }
  .hollow {
    fill: #0e0e0e;
    stroke: #6f6c66;
    stroke-width: 1.2;
  }
  svg path.blue {
    stroke: #2b5cff;
    stroke-width: 1.6;
  }
  svg path.far {
    opacity: 0;
  }
  .zoom {
    padding: 0 6px;
    font-size: 12px;
    color: #a09b92;
  }
  .ring {
    fill: none;
    stroke: #2b5cff;
    stroke-width: 1.2;
  }
  .head {
    fill: #2b5cff;
  }
  .dotstart {
    fill: #2b5cff;
  }
  svg path.hit {
    stroke: transparent;
    stroke-width: 16;
    pointer-events: stroke;
    cursor: pointer;
  }
  .col {
    position: absolute;
    top: 94px;
    font-size: 22px;
    font-weight: 500;
    letter-spacing: -0.03em;
    color: #cfcac0;
  }
  .entry {
    position: absolute;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: center;
    text-align: left;
    padding: 8px 18px;
    border: 0;
    border-radius: 26px;
    background: #1c1c1c;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .entry b {
    font-weight: 500;
    font-size: 16.5px;
  }
  .entry small {
    color: #8b877f;
    font-size: 13px;
    line-height: 1.25;
  }
  .entry.picked {
    box-shadow: inset 0 0 0 2px #ff5100;
  }
  .node {
    position: absolute;
  }
  .dim {
    opacity: 0.22;
  }
  .shot {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: 14px;
    background: #fbfbfa;
    overflow: hidden;
    cursor: pointer;
  }
  .shot img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
    display: block;
  }
  .calm {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-size: 12px;
    color: #8a8a86;
  }
  .tag {
    position: absolute;
    right: -8px;
    top: -12px;
    padding: 4px 11px;
    border-radius: 13px;
    background: #1f5eff;
    color: #fff;
    font-size: 13px;
    font-weight: 500;
  }
  .tag.hot {
    background: #ff5100;
  }
  .title {
    display: block;
    margin-top: 8px;
    font-size: 16.5px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }
  .path,
  .quiet {
    display: block;
    color: #8b877f;
    font-size: 13.5px;
  }
  .quiet {
    font-size: 12.5px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 9px;
  }
  .chips span {
    padding: 4px 11px;
    border-radius: 13px;
    background: #1c1c1c;
    color: #d8d4cb;
    font-size: 13.5px;
    white-space: nowrap;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chips span.hot {
    background: none;
    box-shadow: inset 0 0 0 1.4px #ff5100;
    color: #ff8a4d;
  }
  .dock {
    position: absolute;
    left: 50%;
    bottom: 18px;
    transform: translateX(-50%);
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: 999px;
    background: var(--sh-card);
    box-shadow: var(--sh-shadow);
  }
  .dock button {
    white-space: nowrap;
    min-width: 46px;
    height: var(--sh-h40);
    border: 0;
    border-radius: 20px;
    background: transparent;
    color: #f1efe9;
    font: inherit;
    font-size: var(--sh-t14);
    cursor: pointer;
  }
  .dock .pill {
    padding: 0 16px;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .dock .pill.on {
    box-shadow: inset 0 0 0 1.5px #1f5eff;
  }
  .dock em {
    font-style: normal;
    padding: 1px 8px;
    border-radius: 10px;
    background: #1f5eff;
    font-size: var(--sh-t13);
  }
  .dock em.hot {
    background: #ff5100;
  }
  .caption {
    position: absolute;
    left: 50%;
    bottom: calc(var(--sh-h40) + 44px);
    margin: 0;
    transform: translateX(-50%);
    color: #8b877f;
    font-size: var(--sh-t13);
  }
  .note {
    margin: 40px;
    color: #a09b92;
  }
</style>
