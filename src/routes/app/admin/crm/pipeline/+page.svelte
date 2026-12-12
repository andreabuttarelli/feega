<script lang="ts">
  import PipelineView from '../PipelineView.svelte';
  import Unavailable from '../Unavailable.svelte';

  let { data } = $props();
</script>

{#if data.unavailable}
  <Unavailable />
{:else}
  <PipelineView funnel={data.board.funnel} total={data.board.total} />
{/if}
