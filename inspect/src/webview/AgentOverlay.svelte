<script lang="ts">
  import Pin from '@lucide/svelte/icons/pin';
  import PinOff from '@lucide/svelte/icons/pin-off';
  import X from '@lucide/svelte/icons/x';
  import type { ComponentProps } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import AgentAvatar from './AgentAvatar.svelte';
  import AiPanel from './AiPanel.svelte';
  import { ai } from './ai-state.svelte';

  type Props = Pick<ComponentProps<typeof AiPanel>, 'context' | 'tohost' | 'capture' | 'onconnect'> & { def: AgentDef | null; pinned: boolean; onpin: () => void; onclose: () => void };

  let { def, pinned, onpin, onclose, context, tohost, capture, onconnect }: Props = $props();

  const provider = $derived(ai.agents.find((agent) => agent.id === def?.provider)?.label ?? def?.provider ?? '');

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !pinned) {
      onclose();
    }
  }
</script>

<svelte:window onkeydown={keydown} />

<section class="overlay" class:pinned data-testid="agent-overlay" aria-label={def ? `${def.name} chat` : 'Agent chat'}>
  <header>
    {#if def}<AgentAvatar seed={def.slug} provider={def.provider} label={def.provider} size={24} />{/if}
    <span class="who"><span class="name" data-testid="overlay-name">{def?.name ?? 'Agent'}</span><span class="provider" data-testid="overlay-provider">{provider}</span></span>
    <button type="button" class="icon" class:on={pinned} aria-label={pinned ? 'Unpin' : 'Pin to the right bar'} aria-pressed={pinned} title={pinned ? 'Unpin' : 'Pin to the right bar'} data-testid="overlay-pin" onclick={onpin}>{#if pinned}<PinOff size={14} />{:else}<Pin size={14} />{/if}</button>
    <button type="button" class="icon" aria-label="Close" title="Close (Esc)" data-testid="overlay-close" onclick={onclose}><X size={14} /></button>
  </header>
  <div class="chat"><AiPanel {context} {tohost} {capture} {onconnect} /></div>
</section>

<style>
  .overlay {
    position: fixed;
    z-index: 15;
    top: var(--rail-top, 40px);
    right: 0;
    bottom: 0;
    width: var(--overlay-w, 380px);
    display: flex;
    flex-direction: column;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    box-shadow: -8px 0 24px rgb(0 0 0 / 0.25);
    color: var(--ui-text);
  }

  .overlay.pinned {
    box-shadow: none;
  }

  header {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 44px;
    flex: none;
    padding: 0 10px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .who {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    line-height: 1.2;
  }

  .name {
    font-weight: 600;
    font-size: var(--ui-text-sm);
  }

  .provider {
    font-size: var(--ui-text-xs);
    color: var(--ui-text-3);
  }

  .icon {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover,
  .icon.on {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .chat {
    flex: 1;
    min-height: 0;
    display: flex;
  }

  .chat > :global(*) {
    width: 100%;
    min-height: 0;
  }
</style>
