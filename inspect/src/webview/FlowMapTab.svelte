<script lang="ts">
  import { onMount } from 'svelte';
  import FlowMap from './FlowMap.svelte';
  import FlowsBar from './FlowsBar.svelte';
  import { routesOf } from '../flow-map/recorded';
  import { flowList } from './flow-list-state.svelte';
  import { sessionSnaps } from './canvas-session';
  import { Size } from './sizes';
  import { askFlowMap, flowMapView, mapOpened } from './flow-map-state.svelte';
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

  const pictures = $derived.by(() => {
    tick;

    return Object.fromEntries(
      (flowMapView.map?.screens ?? []).flatMap((screen) => {
        const url = (sessionSnaps.get(`${screen.route}::${Size.Desktop}`) ?? sessionSnaps.get(`${screen.route}::${Size.Phone}`))?.url;

        return url ? [[screen.route, url]] : [];
      })
    );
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
  <FlowMap map={flowMapView.map} {pictures} onopen={mapOpened} {path} />
</div>
