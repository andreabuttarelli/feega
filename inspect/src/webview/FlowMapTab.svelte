<script lang="ts">
  import { onMount } from 'svelte';
  import FlowMap from './FlowMap.svelte';
  import { routesOf } from '../flow-map/recorded';
  import { flowList } from './flow-list-state.svelte';
  import { askFlowMap, flowMapHooks, flowMapView, mapOpened } from './flow-map-state.svelte';
  import { SNAP_CONCURRENCY, snapQueue, type SnapJob, type StoredSnap } from './canvas-snaps';
  import { CARD_W, CROP_H, layoutMap } from '../flow-map/layout';
  import { cropsOf, groupHeight, type Crops } from '../flow-map/rings';
  import { light } from './flow-light.svelte';

  const REFRESH_MS = 1500;

  let tick = $state(0);
  let picked = $state<string | null>(null);

  const path = $derived.by(() => {
    const row = flowList.rows.find((one) => one.slug === picked);

    return row && flowMapView.map ? routesOf(row.urls, flowMapView.map.screens.map((screen) => screen.route)) : null;
  });

  $effect(() => {
    light.slug && (picked = light.slug);
  });

  const DEVICE = { w: 1440, h: 900 };
  const PICTURE_SCALE = 0.6;
  const CROP_GAP = 10;
  const FIT = { scale: 1, x: 0, y: 0 };
  const mapStore = new Map<string, StoredSnap>();

  const queue = snapQueue({ max: SNAP_CONCURRENCY, store: mapStore, capture: (job, signal) => (flowMapHooks.capture ? flowMapHooks.capture(job, signal) : Promise.resolve(null)), changed: () => tick++ });

  const keyOf = (route: string) => `map::${route}`;

  $effect(() => {
    const map = flowMapView.map;
    const ready = flowMapHooks.capture;
    if (!map || !ready) {
      return;
    }
    const spots = new Map(map.layout.placements.map((one) => [one.id, one]));
    const pathsOf = (route: string) => [...new Set(map.edges.filter((edge) => edge.from === route).map((edge) => edge.path.split(/[?#]/)[0]))];
    const jobs = map.screens.flatMap((screen): SnapJob[] => {
      const target = screen.gated ? null : flowMapHooks.targetOf(screen.route);
      const spot = spots.get(screen.route);

      return target && spot ? [{ key: keyOf(screen.route), target, x: spot.box.x, y: spot.box.y, width: CARD_W, height: CROP_H, device: DEVICE, all: true, sources: [...screen.sources], paths: pathsOf(screen.route), scale: PICTURE_SCALE }] : [];
    });
    queue.want(jobs, FIT, { w: map.layout.width, h: map.layout.height });
  });

  const snaps = $derived.by(() => {
    tick;

    return Object.fromEntries((flowMapView.map?.screens ?? []).flatMap((screen) => {
      const snap = mapStore.get(keyOf(screen.route));

      return snap && !screen.gated ? [[screen.route, { url: snap.url, height: snap.height, ways: snap.anchors ?? [], width: snap.geometry?.width ?? DEVICE.w, viewport: snap.geometry?.height ?? DEVICE.h }]] : [];
    }));
  });

  const crops = $derived<Record<string, Crops>>(Object.fromEntries(Object.entries(snaps).map(([route, snap]) => [route, cropsOf(snap.ways, snap.viewport, snap.height, CARD_W / snap.width, CROP_GAP)])));

  const laidOut = $derived.by(() => {
    const raw = flowMapView.map;

    return raw ? { ...raw, layout: layoutMap(raw.entries, raw.screens, raw.edges, Object.fromEntries(Object.entries(crops).map(([route, one]) => [route, groupHeight(one)]))) } : null;
  });

  onMount(() => {
    askFlowMap();
    const timer = setInterval(() => tick++, REFRESH_MS);

    return () => clearInterval(timer);
  });
</script>

<div class="flow-map-tab" data-testid="flow-map-tab">
  <FlowMap map={laidOut} {snaps} {crops} onopen={mapOpened} {path} />
</div>
