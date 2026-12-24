<script lang="ts">
  import { onMount } from 'svelte';
  import FlowMap from './FlowMap.svelte';
  import FlowsBar from './FlowsBar.svelte';
  import { routesOf } from '../flow-map/recorded';
  import { flowList } from './flow-list-state.svelte';
  import { sessionSnaps } from './canvas-session';
  import { Size } from './sizes';
  import { askFlowMap, flowMapHooks, flowMapView, mapOpened } from './flow-map-state.svelte';
  import { SNAP_CONCURRENCY, snapQueue, type SnapJob } from './canvas-snaps';
  import { CARD_W, PICTURE_H } from '../flow-map/layout';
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

  const pick = (slug: string) => (picked = picked === slug ? null : slug);

  const DEVICE = { w: 1440, h: 900 };
  const FIT = { scale: 1, x: 0, y: 0 };

  const queue = snapQueue({ max: SNAP_CONCURRENCY, store: sessionSnaps, capture: (job, signal) => (flowMapHooks.capture ? flowMapHooks.capture(job, signal) : Promise.resolve(null)), changed: () => tick++ });

  const keyOf = (route: string) => `${route}::${Size.Desktop}`;

  $effect(() => {
    const map = flowMapView.map;
    const ready = flowMapHooks.capture;
    if (!map || !ready) {
      return;
    }
    const spots = new Map(map.layout.placements.map((one) => [one.id, one]));
    const jobs = map.screens.flatMap((screen): SnapJob[] => {
      const target = flowMapHooks.targetOf(screen.route);
      const spot = spots.get(screen.route);

      return target && spot ? [{ key: keyOf(screen.route), target, x: spot.box.x, y: spot.box.y, width: CARD_W, height: PICTURE_H, device: DEVICE, sources: [...screen.sources] }] : [];
    });
    queue.want(jobs, FIT, { w: map.layout.width, h: map.layout.height });
  });

  const snaps = $derived.by(() => {
    tick;

    return Object.fromEntries((flowMapView.map?.screens ?? []).flatMap((screen) => {
      const snap = sessionSnaps.get(keyOf(screen.route));

      return snap ? [[screen.route, { url: snap.url, height: snap.height, anchors: snap.anchors ?? [] }]] : [];
    }));
  });

  onMount(() => {
    askFlowMap();
    const timer = setInterval(() => tick++, REFRESH_MS);

    return () => clearInterval(timer);
  });
</script>

<div class="flow-map-tab" data-testid="flow-map-tab">
  <div class="flow-map-list">
    <FlowsBar rows={flowList.rows} {picked} missing={flowList.missing} onopen={pick} onrecord={flowList.record} onfind={flowList.find} onagents={flowList.agents} onfill={flowList.fill} />
  </div>
  <FlowMap map={flowMapView.map} {snaps} onopen={mapOpened} {path} />
</div>
