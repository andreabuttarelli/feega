<script lang="ts">
  import { onMount } from 'svelte';
  import { litAlong, litFrom, type Lit } from '../flow-map/lit';
  import { Pick, litBy, type Selection } from '../flow-map/selection';
  import { CARD_W, CROP_H, HEAD_H, TILE_H, TILE_W } from '../flow-map/layout';
  import { aimsOf } from '../flow-map/aims';
  import { roundedPath, routeLines, type RouteLine } from '../flow-map/router';
  import { Goes, ringsOf, type Aim, type Ring, type Way } from '../flow-map/rings';
  import { Mark, StateKind, type FlowMapData, type MapEdge, type MapScreen, type Placement } from '../flow-map/types';
  import { fitView, panBy, wheelOf, zoomAround, percentOf, type CanvasView, type Viewport } from './canvas-view';

  type Snapped = { url: string; height: number; ways: Way[]; width: number; viewport: number };
  type Tile = { key: string; label: string; url: string | null };
  type Props = { map: FlowMapData | null; trees?: Record<string, Tile[]>; onfold?: (route: string) => void; snaps: Record<string, Snapped>; onopen: (route: string) => void; onask: (route: string) => void; onsignin?: () => void; path?: string[] | null };

  let { map, trees = {}, onfold = () => undefined, snaps, onopen, onask, onsignin = () => undefined, path = null }: Props = $props();

  const SHOWN_STATES = 4;
  const DRAG_SLOP = 4;
  const FAR_SCALE = 0.45;
  const NAME_PX = 13;
  const EDGE_PAD = 28;
  const MENU_OPEN_MIN_SCALE = 0.7;
  const HEAD_FONT_MAX = 30;
  const stuck = (top: number, height: number) => Math.min(Math.max(0, -view.y / view.scale - top), height - HEAD_H);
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

  type Line = { id: string; ring: Ring; from: string; to: string; d: string; full: string; stub: string; fadeTo: number; head: string; dot: { x: number; y: number }; count: number; dots: { x: number; y: number }[]; end: { x: number; y: number }; out: { x: number; y: number } };

  const HEAD = 9;
  const GROUP_SNAP = 8;
  const lineKey = (route: string, ring: Ring) => `${route}>${ring.aim.to}|${Math.round((ring.y + ring.h / 2) / GROUP_SNAP)}`;
  const STUB_PX = 24;

  function headOf(points: { x: number; y: number }[]): string {
    const end = points[points.length - 1];
    const before = points[points.length - 2] ?? end;
    const angle = Math.atan2(end.y - before.y, end.x - before.x);
    const side = (turn: number) => `${end.x - HEAD * Math.cos(angle + turn)},${end.y - HEAD * Math.sin(angle + turn)}`;

    return `${end.x},${end.y} ${side(0.45)} ${side(-0.45)}`;
  }

  const rings = $derived.by(() => {
    const all: { route: string; ring: Ring }[] = [];
    const routes = (map?.screens ?? []).map((screen) => screen.route);
    for (const screen of map?.screens ?? []) {
      const spot = spots.get(screen.route);
      const snap = snaps[screen.route];
      if (!spot || !snap) {
        continue;
      }
      const aims = aimsOf(screen.route, snap.ways, map!.edges, routes);
      for (const ring of ringsOf({ x: spot.box.x, y: spot.box.y + HEAD_H }, snap.ways, CARD_W / snap.width, (way) => aims.get(way) as Aim)) {
        all.push({ route: screen.route, ring });
      }
    }

    return all;
  });

  let selected = $state<Selection>({ kind: Pick.None });
  const MENU_ROW = 26;
  const MENU_HEAD = 36;
  const MENU_GAP = 40;
  const SHARED_MIN = 3;
  const menuKey = (ring: Ring) => `${ring.way.text ?? ring.way.tag}>${ring.aim.to}`;
  const isLink = (route: string, ring: Ring) => ring.aim.goes === Goes.Screen && ring.aim.to !== route;

  const sharedKeys = $derived.by(() => {
    const seen = new Map<string, Set<string>>();
    for (const { route, ring } of rings) {
      if (isLink(route, ring)) {
        const k = menuKey(ring);
        seen.set(k, (seen.get(k) ?? new Set()).add(route));
      }
    }
    const need = Math.max(SHARED_MIN, Math.ceil(Object.keys(snaps).length / 2));

    return [...seen].filter(([, routes]) => routes.size >= need).map(([k]) => k);
  });

  const menuSpot = $derived.by(() => {
    const doors = [...spots.values()].filter((one) => one.id.startsWith('in:'));
    if (doors.length === 0 || sharedKeys.length === 0) {
      return null;
    }
    const x = Math.min(...doors.map((one) => one.box.x));
    const w = Math.max(...doors.map((one) => one.box.w));
    const h = MENU_HEAD + sharedKeys.length * MENU_ROW;
    const sorted = [...doors].sort((one, two) => one.box.y - two.box.y);
    const free = sorted.find((door, index) => {
      const next = sorted[index + 1];

      return next !== undefined && next.box.y - (door.box.y + door.box.h + MENU_GAP) - h >= MENU_GAP;
    });
    const last = sorted[sorted.length - 1];
    const y = (free ?? last).box.y + (free ?? last).box.h + MENU_GAP;

    return { id: 'menu', x, y, w, h };
  });

  const lines = $derived.by(() => {
    const found: Line[] = [];
    const first = new Map<string, number>();
    const asked: RouteLine[] = [];
    const shown = new Set(sharedKeys);
    for (const { route, ring } of rings) {
      const spot = spots.get(route);
      const target = ring.aim.to ? spots.get(ring.aim.to) : undefined;
      if (!isLink(route, ring) || ring.way.fixed || !spot || !target) {
        continue;
      }
      if (menuSpot && shown.has(menuKey(ring)) && !(selected.kind === Pick.Page && selected.id === route)) {
        continue;
      }
      const key = lineKey(route, ring);
      if (first.has(key)) {
        found[first.get(key)!].count++;
        found[first.get(key)!].dots.push({ x: ring.x + ring.w, y: ring.y + ring.h / 2 });
        continue;
      }
      const dot = { x: ring.x + ring.w, y: ring.y + ring.h / 2 };
      first.set(key, found.length);
      asked.push({ id: key, from: route, to: ring.aim.to!, start: dot });
      found.push({ id: key, ring, from: route, to: ring.aim.to!, d: '', full: '', stub: '', fadeTo: 0, head: '', dot, count: 1, dots: [dot], end: dot, out: dot });
    }
    if (menuSpot) {
      sharedKeys.forEach((one, index) => {
        const sample = rings.find((item) => isLink(item.route, item.ring) && menuKey(item.ring) === one);
        if (!sample || !spots.get(sample.ring.aim.to!)) {
          return;
        }
        const dot = { x: menuSpot.x + menuSpot.w, y: menuSpot.y + MENU_HEAD + index * MENU_ROW + MENU_ROW / 2 };
        const id = `menu|${one}`;
        asked.push({ id, from: 'menu', to: sample.ring.aim.to!, start: dot });
        found.push({ id, ring: sample.ring, from: 'menu', to: sample.ring.aim.to!, d: '', full: '', stub: '', fadeTo: 0, head: '', dot, count: 1, dots: [dot], end: dot, out: dot });
      });
    }
    const cards = [...spots.values()].map((one) => ({ id: one.id, x: one.box.x, y: one.box.y, w: one.box.w, h: one.box.h }));
    if (menuSpot) {
      cards.push({ id: 'menu', x: menuSpot.x, y: menuSpot.y, w: menuSpot.w, h: menuSpot.h });
    }
    const routes = routeLines(cards, asked);
    const origin = (id: string) => (id === 'menu' && menuSpot ? { x: menuSpot.x, w: menuSpot.w } : (({ box }) => ({ x: box.x, w: box.w }))(spots.get(id)!));

    return found.map((line) => {
      const points = routes.get(line.id);
      if (!points || (line.from !== 'menu' && !spots.get(line.from))) {
        return line;
      }
      const from = origin(line.from);
      const edge = { x: from.x + from.w, y: points[0].y };
      const stubbed = line.from === 'menu' ? points : [edge, ...points.slice(1)];

      return { ...line, d: roundedPath(stubbed), full: roundedPath(points), stub: line.from === 'menu' ? '' : `M ${points[0].x} ${points[0].y} L ${points[0].x + STUB_PX} ${points[0].y}`, fadeTo: points[0].x + STUB_PX, head: headOf(points), end: points[points.length - 1], out: edge };
    });
  });

  let ringOn = $state<string | null>(null);
  const chosen = $derived(litBy(selected, lines.map((line) => ({ id: line.id, from: line.from, to: line.to }))));
  const isDim = (route: string) => chosen !== null && !chosen.pages.has(route);
  const lineDim = (id: string) => chosen !== null && !chosen.lines.has(id);
  const pick = (kind: Pick, id: string) => (selected = selected.kind === kind && selected.id === id ? { kind: Pick.None } : { kind, id });
  const clearPick = () => {
    selected = { kind: Pick.None };
    entryOn = null;
  };
  let ringText = $state<string | null>(null);
  const aimText = (ring: Ring) => (ring.aim.goes === Goes.Stays ? 'stays on this page' : ring.aim.goes === Goes.Anchor ? 'further down on this page' : ring.aim.goes === Goes.Outside ? `leaves the site: ${ring.aim.to}` : `goes to ${ring.aim.to}`);
  const nameOf = (ring: Ring) => ring.way.text ?? ring.way.tag;
  const statesTotal = $derived((map?.screens ?? []).reduce((sum, screen) => sum + screen.states.length + screen.moreStates, 0));

  const countOf = (mark: Mark) => (map?.screens ?? []).filter((screen) => screen.marks.includes(mark)).length;
  const withMark = $derived(filter === null ? null : new Set((map?.screens ?? []).filter((screen) => screen.marks.includes(filter!)).map((screen) => screen.route)));
  const dimmed = (id: string) => isDim(id) || (lit !== null && !lit.nodes.has(id)) || (withMark !== null && !withMark.has(id) && !id.startsWith('in:'));
  const toggle = (mark: Mark) => (filter = filter === mark ? null : mark);

  function chips(screen: MapScreen): { text: string; hot: boolean }[] {
    const named = screen.states.slice(0, SHOWN_STATES).map((state) => ({ text: state.text, hot: state.kind === StateKind.Error || state.kind === StateKind.NotFound || state.kind === StateKind.Limit }));
    const rest = screen.states.length - named.length + screen.moreStates;

    return rest > 0 ? [...named, { text: `${rest} more ${rest === 1 ? 'state' : 'states'}`, hot: false }] : named;
  }

  const sourceOf = (state: MapScreen['states'][number]) => `${state.file}:${state.line}`;
  const edgeText = (edge: MapEdge) => `${edge.kind} in ${edge.file}:${edge.line}${edge.text ? ` · ${edge.text}` : ''}${edge.count > 1 ? ` · ${edge.count} places` : ''}${edge.shared > 1 ? ` · on ${edge.shared} screens` : ''}`;

  const OPEN_MARGIN = 60;
  const heightOfPic = (route: string) => Math.round((snaps[route].height * CARD_W) / snaps[route].width);

  function openingView(): CanvasView {
    const first = (map?.layout.placements ?? []).filter((one) => !one.id.startsWith('in:')).sort((a, b) => a.box.x - b.box.x || a.box.y - b.box.y)[0];

    const left = Math.min(...(map?.layout.placements ?? []).map((one) => one.box.x));
    const span = first ? first.box.x + first.box.w - left + 2 * OPEN_MARGIN : 0;
    const wide = Math.min(1, viewport.w / Math.max(span, 1));
    const withMenu = first !== undefined && wide >= MENU_OPEN_MIN_SCALE;
    const scale = withMenu ? wide : 1;

    return first ? { scale, x: OPEN_MARGIN - (withMenu ? left : first.box.x) * scale, y: OPEN_MARGIN - first.box.y * scale + 30 } : fitView({ x: 0, y: 0, width: map!.layout.width, height: map!.layout.height }, viewport);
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

  function up(event: PointerEvent) {
    const empty = drag !== null && !drag.moved && !(event.target as Element).closest('.whole, .entry, .dock, .pick, rect.ring');
    drag = null;
    if (empty) {
      clearPick();
    }
  }

  const keyed = (event: KeyboardEvent) => event.key === 'Escape' && clearPick();

  function pickEntry(id: string) {
    selected = { kind: Pick.None };
    entryOn = entryOn === id ? null : id;
  }

  function toTop(route: string) {
    const spot = spots.get(route);
    if (!spot) {
      return;
    }
    view = { scale: view.scale, x: OPEN_MARGIN - spot.box.x * view.scale, y: OPEN_MARGIN - spot.box.y * view.scale + 30 };
  }

  const EDGE_FONT = 12;
  const EDGE_CHAR_W = 9;
  const EDGE_ROW = 24;
  const EDGE_BOTTOM_CLEAR = 84;
  const EDGE_TOP_CLEAR = 60;
  const EDGE_SIDE = 8;
  const EDGE_MAX_W = 170;

  const offscreen = $derived.by(() => {
    const found = lines.flatMap((line) => {
      if (chosen === null || !chosen.lines.has(line.id)) {
        return [];
      }
      const x = line.end.x * view.scale + view.x;
      const y = line.end.y * view.scale + view.y;
      if (x >= 0 && x <= viewport.w && y >= 0 && y <= viewport.h) {
        return [];
      }
      const text = map?.screens.find((one) => one.route === line.to)?.title ?? line.to;
      const w = Math.min(text.length * EDGE_CHAR_W + 20, EDGE_MAX_W);

      return [{ id: line.id, to: line.to, text, w, x: Math.min(Math.max(x, w / 2 + EDGE_SIDE), viewport.w - w / 2 - EDGE_SIDE), y: Math.min(Math.max(y, EDGE_TOP_CLEAR), viewport.h - EDGE_BOTTOM_CLEAR) }];
    });
    const unique = found.filter((label, index) => found.findIndex((one) => one.to === label.to) === index);
    const placed: typeof found = [];
    const limit = viewport.h - EDGE_BOTTOM_CLEAR;
    const clash = (label: (typeof found)[number], y: number) => placed.some((one) => Math.abs(one.y - y) < EDGE_ROW && Math.abs(one.x - label.x) < (one.w + label.w) / 2 + EDGE_SIDE);
    for (const label of unique.sort((a, b) => a.y - b.y || a.x - b.x)) {
      const step = label.y >= limit ? -EDGE_ROW : EDGE_ROW;
      let y = label.y;
      while (clash(label, y) && y > EDGE_TOP_CLEAR && y <= limit) {
        y += step;
      }
      placed.push({ ...label, y });
    }

    return placed;
  });

  const fit = () => map && (view = fitView({ x: 0, y: 0, width: map.layout.width, height: map.layout.height }, viewport));
  const step = (factor: number) => (view = zoomAround(view, factor, { x: viewport.w / 2, y: viewport.h / 2 }));
</script>

<svelte:window onkeydown={keyed} />

<div class="map" bind:this={box} data-testid="flow-map" onwheel={wheel} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} role="application" aria-label="Map of the whole app">
  {#if map && map.note}
    <p class="note">{map.note}</p>
  {:else if map}
    <div class="world" style:transform={`translate(${view.x}px, ${view.y}px) scale(${view.scale})`} style:width={`${map.layout.width}px`} style:height={`${map.layout.height}px`}>
      <h1>{map.project}</h1>
      <p class="sub">{map.entries.length} {map.entries.length === 1 ? 'way' : 'ways'} in, {map.screens.length} screens, {statesTotal} states found in the code</p>

      <svg width={map.layout.width} height={map.layout.height}>
        {#each map.layout.arrows.filter((arrow) => arrow.from.startsWith('in:') || view.scale < FAR_SCALE) as arrow (arrow.id)}
          {@const on = lit?.strong.has(arrow.id)}
          {@const side = lit?.weak.has(arrow.id)}
          <path d={arrow.d} class:on class:side class:dim={lit !== null && !on && !side} />
          <path d={arrow.d} class="hit" role="presentation" onpointerenter={() => (hovered = edgeById.get(arrow.id) ?? null)} onpointerleave={() => (hovered = null)} onclick={() => (hovered = edgeById.get(arrow.id) ?? null)}><title>{edgeById.has(arrow.id) ? edgeText(edgeById.get(arrow.id)!) : ''}</title></path>
        {/each}
      </svg>

      {#each map.layout.columns as column (column.x)}
        <div class="col" style:left={`${column.x}px`}>{column.title}</div>
      {/each}

      {#if menuSpot}
        <div class="menu" data-testid="map-menu" style:left={`${menuSpot.x}px`} style:top={`${menuSpot.y}px`} style:width={`${menuSpot.w}px`} style:height={`${menuSpot.h}px`}>
          <b>menu</b>
          {#each sharedKeys as one (one)}<span>{one.split('>')[0]}</span>{/each}
        </div>
      {/if}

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
            <div class="head" style:height={`${HEAD_H}px`} style:transform={`translateY(${stuck(spot.box.y, spot.box.h)}px)`}>
              <b class="title" style:font-size={`${Math.min(NAME_PX / view.scale, HEAD_FONT_MAX)}px`}>{screen.title}</b>
              <small class="path" style:font-size={`${Math.min(NAME_PX / view.scale, HEAD_FONT_MAX)}px`}>{screen.route}</small>
              {#each screen.marks.filter((mark) => TAG_MARKS.has(mark)) as mark (mark)}<span class="tag">{MARK_TEXT[mark]}</span>{/each}
              {#each chips(screen).slice(0, 1) as chip (chip.text)}<button class="chip" class:hot={chip.hot} data-testid="map-fold" onclick={() => onfold(screen.route)}>{chip.text}</button>{/each}
              {#if screen.states.length > 1}<button class="chip" onclick={() => onfold(screen.route)}>+{screen.states.length - 1}</button>{/if}
              {#if chips(screen).length === 0 && screen.cards.length > 0}<button class="chip" data-testid="map-fold" onclick={() => onfold(screen.route)}>{screen.cards.length} {screen.cards.length === 1 ? 'state' : 'states'}</button>{/if}
              {#if selected.kind === Pick.Page && selected.id === screen.route}
                <span class="pick"><button onclick={() => onopen(screen.route)}>open</button><button onclick={() => onask(screen.route)}>ask Feego</button></span>
              {/if}
            </div>
            {#if snaps[screen.route] && !screen.gated}
              <button class="whole" class:picked={selected.kind === Pick.Page && selected.id === screen.route} onclick={() => pick(Pick.Page, screen.route)} ondblclick={() => onopen(screen.route)} aria-label={`Open ${screen.title}`}>
                <img src={snaps[screen.route].url} alt="" draggable="false" style:width={`${CARD_W}px`} />
              </button>
            {:else}
              <button class="shot" class:gated={screen.gated} style:height={`${CROP_H}px`} onclick={() => (screen.gated ? onsignin() : onopen(screen.route))} aria-label={screen.gated ? `Sign in to see ${screen.title}` : `Open ${screen.title}`}>
                <span class="calm">{screen.gated ? 'needs a sign in' : ''}</span>
                {#if screen.gated}<span class="signin" data-testid="map-card-sign-in">sign in</span>{/if}
              </button>
            {/if}
            {#if trees[screen.route]}
              <div class="tree" data-testid="map-tree" style:top={`${HEAD_H + (snaps[screen.route] ? heightOfPic(screen.route) : CROP_H)}px`}>
                {#each trees[screen.route] as tile (tile.key)}
                  <div class="tile" style:width={`${TILE_W}px`}>
                    <div class="thumb" style:height={`${TILE_H}px`}>{#if tile.url}<img src={tile.url} alt="" draggable="false" />{/if}</div>
                    <small>{tile.label}</small>
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        {/if}
      {/each}
      <svg class="over" width={map.layout.width} height={map.layout.height}>
        {#each lines as line (line.id)}
          {@const on = line.id === ringOn || (chosen !== null && chosen.lines.has(line.id)) || (line.ring.aim.edge !== null && lit?.strong.has(line.ring.aim.edge) === true)}
          {@const quiet = chosen !== null && !chosen.lines.has(line.id)}
          {#each line.dots as dot, index (index)}
            <linearGradient id={`fade-${line.id}-${index}`} gradientUnits="userSpaceOnUse" x1={dot.x} y1="0" x2={dot.x + STUB_PX} y2="0"><stop offset="0" stop-color="#2b5cff" stop-opacity="0.9" /><stop offset="1" stop-color="#2b5cff" stop-opacity="0" /></linearGradient>
          {/each}
          <g class:rest={!on} class:faint={quiet}>
            {#if on && line.count === 1}
              <path d={line.full} class="blue" />
            {:else}
              {#each line.dots as dot, index (index)}
                <path d={`M ${dot.x} ${dot.y} L ${dot.x + STUB_PX} ${dot.y}`} class="stubline" style:stroke={`url(#fade-${line.id}-${index})`} />
              {/each}
              <path d={line.d} class="blue" />
            {/if}
            <polygon class="head" points={line.head} role="presentation" data-testid="map-arrowhead" onclick={() => toTop(line.to)} />
          </g>
          {#if line.count > 1}<text class="times" x={line.out.x + 8} y={line.out.y - 8}>×{line.count}</text>{/if}
        {/each}
        {#each rings as { route, ring }, index (`${route}|${index}`)}
          {@const key = lineKey(route, ring)}
          <rect class="ring" class:faint={chosen !== null && !chosen.lines.has(key) && !(selected.kind === Pick.Page && selected.id === route)} class:stays={ring.aim.goes === Goes.Stays || ring.aim.goes === Goes.Anchor} class:out={ring.aim.goes === Goes.Outside} x={ring.x} y={ring.y} width={ring.w} height={ring.h} rx="2" role="presentation" onpointerenter={() => ((ringOn = key), (ringText = `${nameOf(ring)}: ${aimText(ring)}`))} onpointerleave={() => ((ringOn = null), (ringText = null))} onclick={(event) => (event.stopPropagation(), pick(Pick.Line, key))} ondblclick={() => onopen(route)} />
          {#if ring.aim.goes === Goes.Outside}<text class="times" x={ring.x + ring.w + 3} y={ring.y + 10}>↗</text>{/if}
        {/each}
      </svg>
    </div>

    {#each offscreen as edge (edge.id)}
      <button class="edge" data-testid="map-edge" style:left={`${edge.x}px`} style:top={`${edge.y}px`} onclick={() => toTop(edge.to)}>{edge.text}</button>
    {/each}

    <div class="dock">
      {#if countOf(Mark.Changed) > 0}<button class="pill" class:on={filter === Mark.Changed} onclick={() => toggle(Mark.Changed)}>changed <em>{countOf(Mark.Changed)}</em></button>{/if}
      {#if countOf(Mark.Unseen) > 0}<button class="pill" class:on={filter === Mark.Unseen} onclick={() => toggle(Mark.Unseen)}>never opened <em class="hot">{countOf(Mark.Unseen)}</em></button>{/if}
      <button onclick={fit} aria-label="Fit the map">fit</button>
      <button onclick={() => step(1 / 1.25)} aria-label="Zoom out">−</button>
      <span class="zoom">{percentOf(view.scale)}</span>
      <button onclick={() => step(1.25)} aria-label="Zoom in">+</button>
    </div>
    {#if ringText || hovered || (path && path.length > 0) || entryOn}
      <p class="caption">{ringText ? ringText : hovered ? edgeText(hovered) : path && path.length > 0 ? 'the recorded path' : 'click the way in again to show everything'}</p>
    {/if}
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
    container-type: inline-size;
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
    z-index: 2;
    left: 40px;
    top: 28px;
    margin: 0;
    font-size: 13px;
    font-weight: 500;
    letter-spacing: -0.01em;
    background: #0e0e0e;
  }
  .sub {
    position: absolute;
    left: 42px;
    z-index: 2;
    top: 48px;
    margin: 0;
    color: #a09b92;
    font-size: 12px;
    background: #0e0e0e;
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
    stroke: #2b5cff;
    stroke-width: 3;
  }
  svg path.side {
    stroke: #2b5cff;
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
    display: grid;
    place-items: center;
    min-width: 52px;
    padding: 0 6px;
    font-size: 12px;
    color: #a09b92;
  }
  .ring {
    fill: transparent;
    stroke: #2b5cff;
    stroke-width: 1.4;
    pointer-events: all;
    cursor: pointer;
  }
  .ring.stays {
    stroke: #8a8a86;
  }
  .ring.out {
    stroke-dasharray: 3 2;
  }
  .shot.gated {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
  }

  .gated .calm {
    height: auto;
  }

  .signin {
    padding: 6px 18px;
    border-radius: 999px;
    background: #2b5cff;
    color: #fff;
    font-size: 15px;
  }

  .head {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
    overflow: hidden;
    color: #f2eee6;
  }
  .head .title {
    margin: 0;
    background: #0e0e0e;
    padding-right: 4px;
    font-weight: 500;
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .head .path {
    background: #0e0e0e;
    color: #8a8a86;
    flex: 0 100 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .head .tag {
    flex: none;
  }
  .head .chip {
    flex: none;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
    padding: 1px 8px;
    border: 1px solid #ff5100;
    border-radius: 999px;
    color: #ff5100;
    font-size: 11px;
  }
  .pick {
    flex: none;
    margin-left: auto;
    display: flex;
    gap: 4px;
  }
  .pick button {
    padding: 2px 10px;
    border: 0;
    border-radius: 999px;
    background: #2b5cff;
    color: #fff;
    font: inherit;
    cursor: pointer;
  }
  .menu {
    position: absolute;
    box-sizing: border-box;
    padding: 8px 12px;
    border: 1px solid #3a3a38;
    border-radius: 12px;
    background: #141414;
    color: #cfcbc2;
    font-size: 12px;
    line-height: 26px;
    display: flex;
    flex-direction: column;
  }
  .menu b {
    line-height: 20px;
    margin-bottom: 8px;
  }
  .menu span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  g.faint,
  .ring.faint {
    opacity: 0.25;
  }
  .whole.picked {
    outline: 2px solid #2b5cff;
  }
  g.rest {
    opacity: 0.45;
  }
  .stubline {
    fill: none;
    stroke-width: 1.4;
  }
  .times {
    fill: #2b5cff;
    font-size: 12px;
    pointer-events: none;
  }
  .whole {
    position: relative;
    margin-top: 36px;
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    overflow: hidden;
    border-radius: 14px;
    background: #fff;
    cursor: pointer;
  }
  .crop img {
    display: block;
    max-width: none;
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
    z-index: 2;
    background: #0e0e0e;
    padding: 0 6px 0 0;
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
  .edge {
    position: absolute;
    z-index: 5;
    transform: translate(-50%, -50%);
    width: auto;
    height: auto;
    max-width: 170px;
    box-sizing: border-box;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    line-height: 16px;
    padding: 2px 8px;
    border: 1px solid #2b5cff;
    border-radius: 999px;
    background: #0e0e0e;
    color: #f1efe9;
    font-size: 12px;
    cursor: pointer;
  }
  svg.over polygon.head {
    pointer-events: all;
    cursor: pointer;
  }
  .entry.picked {
    box-shadow: inset 0 0 0 2px #2b5cff;
  }
  .node {
    position: absolute;
  }
  .tree {
    position: absolute;
    left: 0;
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding-top: 8px;
    box-sizing: border-box;
  }
  .tile small {
    display: block;
    margin-top: 4px;
    color: #a09b92;
    font-size: 11px;
    line-height: 12px;
    max-height: 24px;
    overflow: hidden;
  }
  .thumb {
    overflow: hidden;
    border-radius: 6px;
    background: #1a1a19;
  }
  .thumb img {
    width: 100%;
    display: block;
  }
  .dim {
    opacity: 0.22;
  }
  .shot {
    display: block;
    margin-top: 36px;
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
    padding: 4px 12px;
    border-radius: 999px;
    background: var(--sh-card);
    pointer-events: none;
  }
  @container (max-width: 640px) {
    .dock {
      bottom: 72px;
    }

    .caption {
      bottom: calc(var(--sh-h40) + 96px);
    }
  }
  .note {
    margin: 40px;
    color: #a09b92;
  }
</style>
