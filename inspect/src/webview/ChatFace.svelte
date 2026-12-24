<script lang="ts">
  import AiPanel from './AiPanel.svelte';
  import type { FaceProps } from './chat-registry.svelte';

  let { def, store, shared }: FaceProps = $props();
</script>

{#if store}
  <AiPanel phone column {store} title={def.name} role={def.role} seed={def.slug} slug={def.slug} pageChip={false} feegoMenu {...shared} />
{/if}
