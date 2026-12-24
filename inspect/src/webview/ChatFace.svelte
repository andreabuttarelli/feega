<script lang="ts">
  import AiPanel from './AiPanel.svelte';
  import type { FaceProps } from './chat-registry.svelte';
  import ChatProposalCard from './swipes/ChatProposalCard.svelte';
  import BringInRow from './BringInRow.svelte';
  import DesignLinkCard from './DesignLinkCard.svelte';
  import { designLinkIn } from './design-link';
  import { ItemKind } from '../host/ai/transcript';

  let { def, store, shared }: FaceProps = $props();

  const lastUser = $derived(store?.items.findLast((item) => item.kind === ItemKind.User));
  const link = $derived(lastUser && 'text' in lastUser ? designLinkIn(lastUser.text) : null);
  const empty = $derived((store?.items.length ?? 0) === 0);
</script>

{#snippet proposal()}<ChatProposalCard />{#if link}<DesignLinkCard {link} />{:else if empty}<BringInRow />{/if}{/snippet}

{#if store}
  <AiPanel phone {store} title={def.name} role={def.role} seed={def.slug} slug={def.slug} pageChip={false} feegoMenu {...shared} extra={proposal} />
{/if}
