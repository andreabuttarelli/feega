<script lang="ts">
  import AiPanel from './AiPanel.svelte';
  import type { FaceProps } from './chat-registry.svelte';
  import ChatProposalCard from './swipes/ChatProposalCard.svelte';

  let { def, store, shared }: FaceProps = $props();
</script>

{#snippet proposal()}<ChatProposalCard />{/snippet}

{#if store}
  <AiPanel phone column {store} title={def.name} role={def.role} seed={def.slug} slug={def.slug} pageChip={false} feegoMenu {...shared} extra={proposal} />
{/if}
