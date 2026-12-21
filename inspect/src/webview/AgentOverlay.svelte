<script lang="ts">
  import Pin from '@lucide/svelte/icons/pin';
  import PinOff from '@lucide/svelte/icons/pin-off';
  import Brain from '@lucide/svelte/icons/brain';
  import Settings from '@lucide/svelte/icons/settings';
  import X from '@lucide/svelte/icons/x';
  import type { ComponentProps } from 'svelte';
  import type { AgentDef } from '../agents/agent-def';
  import AgentSettings from './AgentSettings.svelte';
  import AiPanel from './AiPanel.svelte';
  import type { ChatState } from './ai-state.svelte';
  import CloudSteps from './CloudSteps.svelte';
  import type { CloudAgent } from './cloud-agent';
  import { DEFAULT_CHAT_PX, chatWidth } from './chat-columns';
  import RailTip from './RailTip.svelte';
  import { Tooltip } from 'bits-ui';

  type Props = Pick<ComponentProps<typeof AiPanel>, 'context' | 'focusTick' | 'onclearcontext' | 'tohost' | 'capture' | 'onconnect'> & { cloud?: CloudAgent | null; onundo?: (id: string) => void; def: AgentDef | null; pinned: boolean; settings: boolean; onsave: (def: AgentDef) => void; onremove: (def: AgentDef) => void; onpin: () => void; onclose: () => void; width?: number; onwidth?: (px: number) => void; store?: ChatState; focused?: boolean; scrim?: boolean };

  let { store, focused = false, scrim = true, width = DEFAULT_CHAT_PX, onwidth = () => undefined, cloud = null, onundo = () => undefined, def, pinned, settings = $bindable(false), onsave, onremove, onpin, onclose, context, focusTick = 0, onclearcontext, tohost, capture, onconnect }: Props = $props();

  let sizing = $state<{ x: number; width: number } | null>(null);
  let dragged = $state<number | null>(null);
  const shownWidth = $derived(dragged ?? width);

  const clamp = (px: number) => chatWidth(px, window.innerWidth);

  function drag(event: PointerEvent) {
    if (sizing) {
      dragged = clamp(sizing.width + event.clientX - sizing.x);
    }
  }

  function drop() {
    if (dragged !== null) {
      onwidth(dragged);
    }
    sizing = null;
    dragged = null;
  }

  let history = $state(false);

  $effect(() => {
    if (history) {
      settings = false;
    }
  });

  function keydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) {
      return;
    }
    if (settings || history) {
      settings = false;
      history = false;
      return;
    }
    if (!pinned) {
      onclose();
    }
  }
</script>

<svelte:window onkeydown={keydown} />

{#if !pinned && scrim}<button type="button" class="scrim" aria-label="Close agent chat" data-testid="overlay-scrim" onclick={onclose}></button>{/if}
<Tooltip.Provider delayDuration={250}>
<section class="overlay" class:pinned data-focused={focused ? '' : undefined} style:--overlay-w="{shownWidth}px" data-testid="agent-overlay" aria-label={def ? `${def.name} chat` : 'Agent chat'}>
  <AiPanel {store} title={def?.name ?? 'All chats'} seed={def?.slug} slug={def ? def.slug : null} panelOpen={settings && def !== null} bind:historyOpen={history} onpanelclose={() => (settings = false)} onprovider={(provider) => def && onsave({ ...def, provider })} {context} focusTick={focused || !pinned ? focusTick : 0} {onclearcontext} {tohost} {capture} {onconnect}>
    {#snippet extra()}
      {#if cloud}<CloudSteps agent={cloud} {onundo} />{/if}
    {/snippet}
    {#snippet panel()}
      {#if def}<AgentSettings {def} {onsave} {onremove} {tohost} />{/if}
    {/snippet}
    {#snippet leading()}
      <RailTip label={pinned ? 'Unpin' : 'Pin to side'} side="bottom"><button type="button" class="icon float" class:on={pinned} aria-label={pinned ? 'Unpin' : 'Pin to side'} aria-pressed={pinned} data-testid="overlay-pin" onclick={onpin}>{#if pinned}<PinOff size={14} />{:else}<Pin size={14} />{/if}</button></RailTip>
    {/snippet}
    {#snippet agentMenu(close: () => void)}
      {#if def}
        <button type="button" class="menu-row" data-testid="overlay-settings" onclick={() => ((settings = !settings), close())}><Settings size={14} /><span>Agent settings</span></button>
        <button type="button" class="menu-row" data-testid="overlay-memory" onclick={() => ((settings = true), close())}><Brain size={14} /><span>Memory</span></button>
      {/if}
    {/snippet}
    {#snippet actions()}
      <RailTip label="Close (Esc)" side="bottom"><button type="button" class="icon float" aria-label="Close" data-testid="overlay-close" onclick={onclose}><X size={14} /></button></RailTip>
    {/snippet}
  </AiPanel>
  <span class="edge" role="separator" aria-orientation="vertical" aria-label="Resize the chat" data-testid="overlay-resize" onpointerdown={(e) => ((e.currentTarget as HTMLElement).setPointerCapture(e.pointerId), (sizing = { x: e.clientX, width }))} onpointermove={drag} onpointerup={drop}></span>
</section>
</Tooltip.Provider>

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
    left: var(--rail-w, 44px);
    bottom: 0;
    width: min(var(--overlay-w, 640px), calc(100vw - 56px));
    max-width: 100%;
    box-sizing: border-box;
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
    position: relative;
    top: auto;
    left: auto;
    bottom: auto;
    flex: none;
    height: 100%;
    box-shadow: none;
    animation: none;
  }

  .edge {
    position: absolute;
    top: 0;
    right: -3px;
    bottom: 0;
    z-index: 2;
    width: 6px;
    cursor: col-resize;
  }

  .edge:hover {
    background: var(--ui-accent);
    opacity: 0.4;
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

  :global(.menu-row) {
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--ui-hit);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  :global(.menu-row:hover) {
    background: var(--ui-input-hover);
  }

  .overlay > :global(.ai) {
    flex: 1;
    min-height: 0;
  }
</style>
