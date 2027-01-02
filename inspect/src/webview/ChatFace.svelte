<script lang="ts">
  import { ai } from './ai-state.svelte';
  import { nameOf, shownDefName } from './chat-face';
  import AiPanel from './AiPanel.svelte';
  import type { FaceProps } from './chat-registry.svelte';
  import DesignLinkCard from './DesignLinkCard.svelte';
  import { designLinkIn } from './design-link';
  import { ItemKind } from '../host/ai/transcript';

  type Props = FaceProps & { placeProject?: string; placeMain?: boolean; placeAtHome?: boolean };

  let { def, store, shared, placeProject, placeMain = false, placeAtHome = false }: Props = $props();

  const lastUser = $derived(store?.items.findLast((item) => item.kind === ItemKind.User));
  const link = $derived(lastUser && 'text' in lastUser ? designLinkIn(lastUser.text) : null);
  const title = $derived((store?.chat && nameOf(ai.chats, store.chat)) || shownDefName(def));
</script>

{#snippet bringing()}{#if link}<DesignLinkCard {link} />{/if}{/snippet}

{#if store}
  <AiPanel phone column {store} {title} role={def.role} seed={def.slug} slug={def.slug} pageChip={false} feegoMenu {...shared} extra={bringing} {placeProject} {placeMain} {placeAtHome} />
{/if}
