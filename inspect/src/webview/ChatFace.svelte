<script lang="ts">
  import AiPanel from './AiPanel.svelte';
  import type { FaceProps } from './chat-registry.svelte';
  import ChatProposalCard from './swipes/ChatProposalCard.svelte';

  let { def, store, shared }: FaceProps = $props();
</script>

{#snippet proposal()}<ChatProposalCard />{/snippet}

{#if store}
<<<<<<< HEAD
  <AiPanel phone {store} title={def.name} role={def.role} seed={def.slug} slug={def.slug} pageChip={false} {...shared} />
||||||| 9bcdc0f76f
  <AiPanel phone {store} title={def.name} role={def.role} seed={def.slug} slug={def.slug} {...shared} />
=======
  <AiPanel phone {store} title={def.name} role={def.role} seed={def.slug} slug={def.slug} {...shared} extra={proposal} />
>>>>>>> origin/redesign-swipes
{/if}
