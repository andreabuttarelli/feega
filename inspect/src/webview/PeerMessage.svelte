<script lang="ts">
  import AgentAvatar from './AgentAvatar.svelte';
  import { Badge } from './agent-badge';
  import { PeerKind, type PeerFrom } from '../host/ai/transcript';

  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import GitFork from '@lucide/svelte/icons/git-fork';

  type Props = { from: PeerFrom; peer: PeerKind; text: string; open?: boolean; onopen?: (chat: string) => void };

  const VERBS: Record<PeerKind, string> = { [PeerKind.Message]: 'sent a message', [PeerKind.Reply]: 'replied' };
  const AVATAR_PX = 20;

  let { from, peer, text, open: opened = true, onopen }: Props = $props();

  let open = $state(true);

  $effect(() => {
    open = opened;
  });
</script>

<div class="peer" data-testid="ai-peer" data-peer={peer}>
  <button type="button" class="who" data-testid="ai-peer-toggle" aria-expanded={open} onclick={() => (open = !open)}>
    <AgentAvatar seed={from.slug} provider={from.provider} label={from.provider} size={AVATAR_PX} badge={Badge.Hidden} />
    <span class="label">{from.name} {VERBS[peer]}</span>
    <span class="caret" class:open><ChevronRight size={12} /></span>
  </button>
  {#if open}<p>“{text}”</p>{/if}
  {#if from.chat}<button type="button" class="run" data-testid="ai-peer-run" onclick={() => onopen?.(from.chat!)}><GitFork size={11} />Open run</button>{/if}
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

  .run {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 7px;
    border: 0;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ui-accent) 14%, transparent);
    color: var(--ui-accent);
    font: inherit;
    font-size: 11px;
    cursor: pointer;
  }

  .run:hover {
    background: color-mix(in srgb, var(--ui-accent) 24%, transparent);
  }

  p {
    margin: 0;
    font-size: 11px;
    text-align: center;
    white-space: pre-wrap;
    opacity: 0.75;
  }
</style>
