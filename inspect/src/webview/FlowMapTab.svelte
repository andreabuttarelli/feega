<script lang="ts">
  import { flushSync, onMount, untrack } from 'svelte';
  import FlowMap from './FlowMap.svelte';
  import { routesOf } from '../flow-map/recorded';
  import { flowList } from './flow-list-state.svelte';
  import { askFlowMap, flowMapHooks, flowMapView, mapOpened } from './flow-map-state.svelte';
  import { SNAP_CONCURRENCY, snapQueue, type SnapJob } from './canvas-snaps';
  import { unsavedSnaps } from './canvas-cache';
  import { sessionSnaps } from './canvas-session';
  import { toHost } from './host';
  import { ToHost } from '../messages';
  import { CARD_W, CROP_H, layoutMap, treeHeight } from '../flow-map/layout';
  import { NodeKind, treeOf, type TreeNode } from './flow-tree';
  import { planOf } from './state-card';
  import { light } from './flow-light.svelte';

  const REFRESH_MS = 1500;

  let tick = $state(0);
  let picked = $state<string | null>(null);
  let flowsOpen = $state(false);
  const rowPicked = $derived(flowList.rows.find((one) => one.slug === picked) ?? null);
  const pickFlow = (slug: string) => (picked = picked === slug ? null : slug);

  const path = $derived.by(() => {
    const row = flowList.rows.find((one) => one.slug === picked);

    return row && flowMapView.map ? routesOf(row.urls, flowMapView.map.screens.map((screen) => screen.route)) : null;
  });

  $effect(() => {
    light.slug && (picked = light.slug);
  });

  const DEVICE = { w: 1440, h: 900 };
  const PICTURE_SCALE = 0.6;
  const FIT = { scale: 1, x: 0, y: 0 };
  const MAP_KEY = 'map::';

  const queue = snapQueue({ max: SNAP_CONCURRENCY, store: sessionSnaps, capture: (job, signal) => (flowMapHooks.capture ? flowMapHooks.capture(job, signal) : Promise.resolve(null)), changed: keep });

  const keyOf = (route: string) => `${MAP_KEY}${route}`;
  const screens = $derived.by(() => {
    const signed = Boolean(flowMapView.sign?.synced);
    const bounced = new Set(flowMapView.sign?.bounced);

    return (flowMapView.map?.screens ?? []).map((screen) => ({ ...screen, gated: (screen.gated && !signed) || bounced.has(flowMapHooks.targetOf(screen.route) ?? screen.route) }));
  });
  const gatedCount = $derived(screens.filter((screen) => screen.gated).length);
  const gatedText = $derived(`${gatedCount} ${gatedCount === 1 ? 'page needs' : 'pages need'} ${flowMapView.sign?.synced ? 'you to sign in again' : 'a sign in'}`);

  const filesOf = (key: string) => screens.find((screen) => key === keyOf(screen.route) || key.startsWith(`${keyOf(screen.route)}:`))?.sources ?? [];

  function keep() {
    tick++;
    const taken = new Map([...sessionSnaps].filter(([key]) => key.startsWith(MAP_KEY)));
    const entries = unsavedSnaps(taken, (key) => [...filesOf(key)]);
    entries.length > 0 && toHost({ kind: ToHost.FlowsCacheSave, entries });
  }

  $effect(() => {
    const bounced = new Set(flowMapView.sign?.bounced);
    screens.filter(({ route }) => bounced.has(flowMapHooks.targetOf(route) ?? route)).forEach(({ route }) => sessionSnaps.delete(keyOf(route)));
  });
  let folds = $state<string[]>([]);
  function toggleFold(route: string) {
    if (folds.includes(route)) {
      folds = folds.filter((one) => one !== route);
      return;
    }
    folds = [...folds, route];
    flushSync();
    queue.invalidate([keyOf(route)]);
  }
  const treeKey = (node: TreeNode) => `${MAP_KEY}${node.key}`;

  const trees = $derived.by(() => {
    tick;

    return Object.fromEntries(folds.flatMap((route) => {
      const screen = screens.find((one) => one.route === route);
      if (!screen) {
        return [];
      }
      const nodes = treeOf(route, screen.cards, sessionSnaps.get(keyOf(route))?.branches).filter((node) => planOf(node) !== null);

      return [[route, nodes.map((node) => ({ key: node.key, label: node.label, url: node.kind === NodeKind.Branch ? node.url : (sessionSnaps.get(treeKey(node))?.url ?? null) }))]];
    }));
  });

  const below = $derived(Object.fromEntries(Object.entries(trees).map(([route, tiles]) => [route, treeHeight(tiles.length)])));

  $effect(() => {
    const map = flowMapView.map;
    const ready = flowMapHooks.capture;
    if (!map || !ready) {
      return;
    }
    const spots = new Map(map.layout.placements.map((one) => [one.id, one]));
    const pathsOf = (route: string) => [...new Set(map.edges.filter((edge) => edge.from === route).map((edge) => edge.path.split(/[?#]/)[0]))];
    const jobs = screens.flatMap((screen): SnapJob[] => {
      const target = screen.gated ? null : flowMapHooks.targetOf(screen.route);
      const spot = spots.get(screen.route);

      if (!target || !spot) {
        return [];
      }
      const base: SnapJob = { key: keyOf(screen.route), target, x: spot.box.x, y: spot.box.y, width: CARD_W, height: CROP_H, device: DEVICE, all: true, sources: [...screen.sources], paths: pathsOf(screen.route), scale: PICTURE_SCALE };
      if (!folds.includes(screen.route)) {
        return [base];
      }
      const states = treeOf(screen.route, screen.cards, undefined).flatMap((node): SnapJob[] => (planOf(node) !== null && node.way !== null ? [{ ...base, key: treeKey(node), all: false, state: { way: node.way, kind: node.key.split(':state:')[1] } }] : []));

      return [{ ...base, branches: true }, ...states];
    });
    queue.want(jobs, FIT, { w: map.layout.width, h: map.layout.height });
  });

  const snaps = $derived.by(() => {
    tick;

    return Object.fromEntries(screens.flatMap((screen) => {
      const snap = sessionSnaps.get(keyOf(screen.route));

      return snap && !screen.gated ? [[screen.route, { url: snap.url, height: snap.height, ways: snap.anchors ?? [], width: snap.geometry?.width ?? DEVICE.w, viewport: snap.geometry?.height ?? DEVICE.h }]] : [];
    }));
  });

  const heights = $derived(Object.fromEntries(Object.entries(snaps).map(([route, snap]) => [route, Math.round((snap.height * CARD_W) / snap.width)])));

  const laidOut = $derived.by(() => {
    const raw = flowMapView.map;

    return raw ? { ...raw, screens, layout: layoutMap(raw.entries, screens, raw.edges, heights, below) } : null;
  });

  onMount(() => {
    askFlowMap();
    const timer = setInterval(() => tick++, REFRESH_MS);

    return () => clearInterval(timer);
  });
</script>

<div class="flow-map-tab" data-testid="flow-map-tab">
  <FlowMap map={laidOut} {snaps} {trees} onfold={toggleFold} onopen={mapOpened} onask={(route) => flowMapHooks.ask(route)} onsignin={() => flowMapHooks.signIn()} {path} />
  {#if gatedCount > 0 && flowMapView.sign?.installed.length}
    <div class="gate" data-testid="map-gate">
      <span>{gatedText}</span>
      <button type="button" data-testid="map-sign-in" onclick={() => flowMapHooks.signIn()}>sign in</button>
    </div>
  {/if}
  <div class="recorded" data-testid="map-flows">
    <button type="button" class="head" onclick={() => (flowsOpen = !flowsOpen)} aria-expanded={flowsOpen}>flows {flowList.rows.length > 0 ? flowList.rows.length : ''}</button>
    {#if flowsOpen}
      <div class="list">
        {#each flowList.rows as row (row.slug)}
          <button type="button" class="row" class:on={picked === row.slug} onclick={() => pickFlow(row.slug)}>{row.name}</button>
        {/each}
        <button type="button" class="row add" data-testid="map-flow-record" onclick={() => flowList.record()}>record a flow</button>
      </div>
      {#if rowPicked}
        <div class="actions">
          <button type="button" data-testid="map-flow-replay" onclick={() => flowList.replay(rowPicked.slug)}>replay</button>
          {#each rowPicked.urls as url, index (index)}
            <span class="step">{index + 1} {url}<button type="button" onclick={() => flowList.retake(rowPicked.slug, index)}>retake</button><button type="button" onclick={() => flowList.branch(rowPicked.slug, index)}>branch</button></span>
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .flow-map-tab {
    position: relative;
    width: 100%;
    height: 100%;
  }
  .gate {
    position: absolute;
    right: 16px;
    top: 16px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 6px 6px 16px;
    border-radius: 999px;
    background: rgba(20, 20, 20, 0.92);
    color: #f2eee6;
    font-size: 13px;
    white-space: nowrap;
    z-index: 2;
  }
  .gate button {
    padding: 5px 14px;
    border: 0;
    border-radius: 999px;
    background: #2b5cff;
    color: #fff;
    font: inherit;
    cursor: pointer;
  }
  .recorded {
    position: absolute;
    left: 16px;
    bottom: 16px;
    max-width: 340px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px;
    border-radius: 16px;
    background: rgba(20, 20, 20, 0.92);
    color: #f2eee6;
    font-size: 13px;
    z-index: 2;
  }
  .recorded button {
    padding: 5px 12px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .recorded .row.on {
    background: #2b5cff;
  }
  .recorded .add {
    color: #ff5100;
  }
  .actions {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 200px;
    overflow: auto;
  }
  .step {
    display: flex;
    align-items: center;
    gap: 4px;
    color: #cfcbc2;
    font-size: 12px;
  }
</style>
