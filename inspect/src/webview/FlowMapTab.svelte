<script lang="ts">
  import { onMount } from 'svelte';
  import FlowMap from './FlowMap.svelte';
  import { sessionSnaps } from './canvas-session';
  import { Size } from './sizes';
  import { askFlowMap, flowMapView, mapOpened } from './flow-map-state.svelte';

  const REFRESH_MS = 1500;

  let tick = $state(0);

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

<FlowMap map={flowMapView.map} {pictures} onopen={mapOpened} />
