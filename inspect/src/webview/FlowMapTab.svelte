<script lang="ts">
  import { onMount } from 'svelte';
  import FlowMap from './FlowMap.svelte';
  import { askFlowMap, flowMapView, mapOpened } from './flow-map-state.svelte';

  onMount(askFlowMap);
</script>

<FlowMap map={flowMapView.map} pictures={flowMapView.pictures} onopen={mapOpened} />
