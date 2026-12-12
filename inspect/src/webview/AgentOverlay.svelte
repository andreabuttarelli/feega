<script lang="ts">
  import Pin from '@lucide/svelte/icons/pin';
  import PinOff from '@lucide/svelte/icons/pin-off';
  import Settings from '@lucide/svelte/icons/settings';
  import X from '@lucide/svelte/icons/x';
  import type { ComponentProps } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import AgentSettings from './AgentSettings.svelte';
  import AiPanel from './AiPanel.svelte';
  import CloudSteps from './CloudSteps.svelte';
  import type { CloudAgent } from './cloud-agent';

  type Props = Pick<ComponentProps<typeof AiPanel>, 'context' | 'tohost' | 'capture' | 'onconnect'> & { cloud?: CloudAgent | null; onundo?: (id: string) => void; def: AgentDef | null; pinned: boolean; settings: boolean; onsave: (def: AgentDef) => void; onremove: (def: AgentDef) => void; onpin: () => void; onclose: () => void };

  let { cloud = null, onundo = () => undefined, def, pinned, settings = $bindable(), onsave, onremove, onpin, onclose, context, tohost, capture, onconnect }: Props = $props();

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && !pinned) {
      onclose();
    }
  }
</script>

<svelte:window onkeydown={keydown} />

{#if !pinned}<button type="button" class="scrim" aria-label="Close agent chat" data-testid="overlay-scrim" onclick={onclose}></button>{/if}
<section class="overlay" class:pinned data-testid="agent-overlay" aria-label={def ? `${def.name} chat` : 'Agent chat'}>
  <AiPanel title={def?.name ?? 'All chats'} seed={def?.slug} slug={def ? def.slug : null} panelOpen={settings && def !== null} {context} {tohost} {capture} {onconnect}>
    {#snippet extra()}
      {#if cloud}<CloudSteps agent={cloud} {onundo} />{/if}
    {/snippet}
    {#snippet panel()}
      {#if def}<AgentSettings {def} {onsave} {onremove} />{/if}
    {/snippet}
    {#snippet actions()}
      {#if def}<button type="button" class="icon" class:on={settings} aria-label="Agent settings" aria-pressed={settings} title="Agent settings" data-testid="overlay-settings" onclick={() => (settings = !settings)}><Settings size={14} /></button>{/if}
      <button type="button" class="icon" class:on={pinned} aria-label={pinned ? 'Unpin' : 'Pin in place of the left bar'} aria-pressed={pinned} title={pinned ? 'Unpin' : 'Pin in place of the left bar'} data-testid="overlay-pin" onclick={onpin}>{#if pinned}<PinOff size={14} />{:else}<Pin size={14} />{/if}</button>
      <button type="button" class="icon" aria-label="Close" title="Close (Esc)" data-testid="overlay-close" onclick={onclose}><X size={14} /></button>
    {/snippet}
  </AiPanel>
</section>

<style>
  .scrim {
    position: fixed;
    z-index: 30;
    top: 0;
    left: 48px;
    width: calc(100% - 48px);
    height: 100%;
    border: 0;
    padding: 0;
    background: rgb(0 0 0 / 0.25);
    animation: fade 180ms ease-out both;
    cursor: default;
  }

  .overlay {
    position: fixed;
    z-index: 31;
    top: 0;
    left: 48px;
    bottom: 0;
    width: var(--overlay-w, 400px);
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    box-shadow: 8px 0 24px rgb(0 0 0 / 0.25);
    color: var(--ui-text);
    animation: slide 180ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes slide {
    from {
      transform: translateX(-24px);
      opacity: 0;
    }
  }

  @keyframes fade {
    from {
      opacity: 0;
    }
  }

  .overlay.pinned {
    box-shadow: none;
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

  .overlay > :global(.ai) {
    flex: 1;
    min-height: 0;
  }
</style>
