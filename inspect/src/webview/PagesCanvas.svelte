<script lang="ts">
  import CanvasShell from './CanvasShell.svelte';
  import { untrack } from 'svelte';
  import { capturer } from './canvas-capture';
  import type { CanvasFrame } from './canvas-layout';
  import { openOf, type CanvasOpen } from './canvas-open';
  import { sessionSnaps } from './canvas-session';
  import { SNAP_CONCURRENCY, snapQueue, type SnapAnchor, type SnapJob } from './canvas-snaps';
  import { pageKeysOf } from './canvas-stale';
  import type { CanvasView, Viewport } from './canvas-view';
  import ExampleField from './ExampleField.svelte';
  import FlowArrows from './FlowArrows.svelte';
  import { columnsOfPages, layoutFlows, shownDevices, toggleDevice, type Devices } from './flow-layout';
  import { arrowsOf, edgesOf, isErrorPage, type Arrow } from './flows';
  import { hoverGrace } from './hover-grace';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import Tablet from '@lucide/svelte/icons/tablet';
  import type { FilesChange } from './files-change';
  import type { PageTarget } from './comments';
  import type { PageRow } from './pages';
  import { SIZES, Size } from './sizes';

  type Props = { rows: PageRow[]; base: string; onopen: (target: CanvasOpen) => void; onadd: (pattern: string, path: string) => void; oncomment: (page: PageTarget) => void; onclose: () => void; changed: FilesChange | null };

  let { rows, base, onopen, onadd, oncomment, onclose, changed }: Props = $props();

  const EXTRA_DEVICES = [
    { size: Size.Tablet, icon: Tablet },
    { size: Size.Phone, icon: Smartphone }
  ];

  let snaps = $state<Record<string, { url: string; capped: boolean; height: number; anchors?: SnapAnchor[] }>>({});
  let devices = $state<Devices>({});
  let navOpen = $state<string[]>([]);
  let activeKey = $state<string | null>(null);
  let hovered = $state<string | null>(null);
  let unrendered = $state<string[]>([]);
  let view = $state<CanvasView>({ scale: 1, x: 0, y: 0 });
  let viewport = $state<Viewport>({ w: 0, h: 0 });

  const queue = snapQueue({ max: SNAP_CONCURRENCY, store: sessionSnaps, capture: (job) => capturer(base)(job), changed: publish });

  function publish() {
    snaps = Object.fromEntries(queue.snaps);
    unrendered = [...queue.failed];
  }

  publish();

  const heights = $derived(Object.fromEntries(Object.entries(snaps).filter(([, snap]) => snap.height > 0).map(([key, snap]) => [key, snap.height])));
  const columns = $derived(columnsOfPages(rows.map((r) => r.route), edgesOf(rows)));
  const layout = $derived(layoutFlows(rows, columns, devices, heights));
  const shown = $derived(Object.fromEntries(layout.frames.filter((f) => snaps[f.key]).map((f) => [f.key, { url: snaps[f.key].url, capped: snaps[f.key].capped || snaps[f.key].height > f.height }])));

  const sourcesOf = (f: CanvasFrame): string[] => (f.size === Size.Desktop ? [...new Set(rows.find((r) => r.route === f.route)?.refs?.map((ref) => ref.file))] : []);

  const jobOf = (f: CanvasFrame): SnapJob => ({ key: f.key, target: f.target!, x: f.x, y: f.y, width: f.width, height: f.height, device: { w: SIZES[f.size].width ?? f.width, h: SIZES[f.size].height ?? f.height }, sources: sourcesOf(f) });

  $effect(() => {
    queue.want(layout.frames.filter((f) => f.target !== null).map(jobOf), view, viewport);
  });

  let seen = untrack(() => changed);

  $effect(() => {
    if (changed && changed !== seen) {
      seen = changed;
      queue.invalidate(pageKeysOf(layout.frames, changed.files));
    }
  });

  $effect(() => () => queue.want([], view, viewport));

  const watch = (next: CanvasView, size: Viewport) => ((view = next), (viewport = size));
  const anchors = $derived(Object.fromEntries(layout.frames.filter((f) => f.size === Size.Desktop).map((f) => [f.route, snaps[f.key]?.anchors ?? []])));
  const edges = $derived(edgesOf(rows, new Set(navOpen)));
  const arrows = $derived(arrowsOf(edges, layout.frames, view.scale, anchors));
  const active = $derived(arrows.find((arrow) => arrow.key === activeKey) ?? null);
  const ring = $derived.by(() => {
    const card = layout.frames.find((f) => f.route === active?.target && f.size === Size.Desktop);

    return card ? { x: card.x, y: card.y, w: card.width, h: card.height } : null;
  });
  const hover = hoverGrace((route) => (hovered = route));

  const watchArrow = (arrow: Arrow | null) => (activeKey = arrow?.key ?? null);
  const toggleNav = (id: string) => (navOpen = navOpen.includes(id) ? navOpen.filter((one) => one !== id) : [...navOpen, id]);
  const toggle = (route: string, size: Size) => (devices = toggleDevice(devices, route, size));
  const hoverFrame = (frame: CanvasFrame | null) => (frame ? hover.enter(frame.route) : hover.leave());
  const fileOf = (route: string) => rows.find((r) => r.route === route)?.file ?? null;
  const currentRoute = $derived(rows.find((r) => r.current)?.route ?? null);

  const dimsOf = (f: CanvasFrame) => `${SIZES[f.size].label} · ${f.width} × ${f.pageHeight}`;

  const hitOf = (f: CanvasFrame) => ({
    label: `Open ${f.target ?? f.route} at ${SIZES[f.size].label}`,
    title: f.target === null ? 'Dynamic route: type a value to open it' : `Open ${f.target} at ${SIZES[f.size].label}`,
    enabled: f.target !== null
  });

  function open(frame: CanvasFrame) {
    const target = openOf(frame);
    if (target) {
      onopen(target);
    }
  }
</script>

<CanvasShell
  frames={layout.frames}
  bounds={layout.bounds}
  label="Flows"
  testid="pages-canvas"
  frameLabel={dimsOf}
  snapshots={shown}
  {unrendered}
  onview={watch}
  {hitOf}
  onopen={open}
  {onclose}
  onhover={hoverFrame}
>
  {#snippet world()}
    {#each layout.rows as row (row.route)}
      <h2 class="row-label" class:on={row.route === currentRoute} style={`left:${row.x}px;top:${row.y}px`} data-testid="canvas-row" onmouseenter={() => hover.enter(row.route)} onmouseleave={() => hover.leave()}>{row.route}{#if row.dynamic}<span class="tag" data-testid="canvas-example">{row.example?.label ?? 'dynamic'}</span>{/if}{#if hovered === row.route}<span class="tools" data-testid="canvas-tools">{#each EXTRA_DEVICES as { size, icon: Icon } (size)}<button type="button" class="tool" class:on={shownDevices(devices, row.route).includes(size)} data-testid="canvas-device" data-size={size} title={`Show ${SIZES[size].label}`} aria-label={`Show ${SIZES[size].label}`} onclick={() => toggle(row.route, size)}><Icon size="1em" /></button>{/each}{#if fileOf(row.route) !== null && !isErrorPage(row.route)}<button type="button" class="comment" data-testid="canvas-comment" title="Comment on this page" onclick={() => oncomment({ route: row.route, file: fileOf(row.route) })}>Comment</button>{/if}</span>{/if}</h2>
    {/each}
  {/snippet}
  {#snippet overlay()}
    <FlowArrows {arrows} {active} {ring} onhover={watchArrow} ontoggle={toggleNav} />
  {/snippet}
  {#snippet card(frame: CanvasFrame)}
    <b>{frame.route}</b><span>{frame.target === null ? 'Dynamic route' : dimsOf(frame)}</span>
    {#if frame.target === null}<div class="manual"><ExampleField pattern={frame.route} onadd={(path) => onadd(frame.route, path)} /></div>{/if}
  {/snippet}
</CanvasShell>

<style>
  .row-label {
    position: absolute;
    margin: 0;
    color: var(--ui-text-2);
    font-size: calc(var(--label) * 1.15);
    line-height: 1.25;
    font-weight: 500;
    white-space: nowrap;
  }

  .row-label.on {
    color: var(--ui-text);
  }

  .tools {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
    margin-left: 0.8em;
    vertical-align: middle;
  }

  .tool {
    display: grid;
    place-items: center;
    padding: 0.15em 0.3em;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: 0.8em;
    cursor: pointer;
  }

  .tool.on {
    background: var(--ui-accent);
    color: #fff;
  }

  .comment {
    padding: 0 0.6em;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-size: 0.7em;
    font-weight: 400;
    cursor: pointer;
  }

  .tag {
    margin-left: 0.6em;
    padding: 0 0.5em;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    font-size: 0.8em;
    font-weight: 400;
  }

  .manual {
    position: relative;
    z-index: 1;
    width: 60%;
    margin-top: calc(8px / var(--zoom));
    font-size: min(calc(13px / var(--zoom)), 5cqw);
  }

  .manual :global(.field) {
    font-size: inherit;
  }

  .manual :global(input) {
    height: 1.8em;
  }
</style>
