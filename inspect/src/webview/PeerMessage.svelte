<script lang="ts">
  import AgentAvatar from './AgentAvatar.svelte';
  import FeegoMark from './FeegoMark.svelte';
  import { Life } from './glance';
  import { Badge } from './agent-badge';
  import { chatLook } from './chat-look';
  import { PeerKind, type PeerFrom } from '../host/ai/transcript';

  import ChevronRight from '@lucide/svelte/icons/chevron-right';

  type Props = { from: PeerFrom; peer: PeerKind; text: string; open?: boolean; onopen?: (chat: string) => void };

  const VERBS: Record<PeerKind, string> = { [PeerKind.Message]: 'sent a message', [PeerKind.Reply]: 'replied' };
  const AVATAR_PX = 20;

  let { from, peer, text, open: opened = true, onopen }: Props = $props();

  let open = $state(true);
  const chatId = $derived(from.chat ?? (from.address ? from.address.slice(from.address.lastIndexOf('/') + 1) : null));
  const look = $derived(from.face ?? (chatId ? chatLook({ chat: chatId, face: null }) : null));

  $effect(() => {
    open = opened;
  });
</script>

<div class="peer" data-testid="ai-peer" data-peer={peer}>
  <button type="button" class="who" data-testid="ai-peer-toggle" aria-expanded={open} onclick={() => (from.chat ? onopen?.(from.chat) : (open = !open))}>
    {#if look}
      <FeegoMark size={AVATAR_PX} look={look} life={Life.Still} />
    {:else}
      <AgentAvatar seed={from.slug} provider={from.provider} label={from.provider} size={AVATAR_PX} badge={Badge.Hidden} />
    {/if}
    <span class="label">{from.name}</span>
    {#if from.launched}<span class="launched" data-testid="ai-peer-launched">{from.launched}</span>{/if}
    <span class="verb">{VERBS[peer]}</span>
    {#if !from.chat}<span class="caret" class:open><ChevronRight size={12} /></span>{/if}
  </button>
  {#if open}<p>“{text}”</p>{/if}
</div>

<style>
  .peer {
    align-self: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    max-width: 90%;
  }

  .who {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 11px;
    cursor: pointer;
    opacity: 0.75;
  }

  .caret {
    display: inline-flex;
    transition: transform 0.15s;
  }

  .caret.open {
    transform: rotate(90deg);
  }

  .launched,
  .verb {
    opacity: 0.6;
  }

  p {
    margin: 0;
    font-size: 11px;
    text-align: center;
    white-space: pre-wrap;
    opacity: 0.75;
  }
</style>
