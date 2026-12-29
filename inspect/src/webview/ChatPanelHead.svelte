<script lang="ts">
  import type { Snippet } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import PictureInPicture2 from '@lucide/svelte/icons/picture-in-picture-2';
  import ChatGrip from './ChatGrip.svelte';
  import { HeadKind } from './head-kind';
  import { PanelSide } from './chat-panels';
  import type { ChatSide } from '../view-places';

  type Props = { name: string; side: PanelSide; docked: boolean; dockable: boolean; ondock: () => void; onfloat: () => void; kind?: HeadKind; onclose?: () => void; onside?: ((side: ChatSide) => void) | null; extras?: Snippet };

  let { name, side, docked, dockable, ondock, onfloat, kind = HeadKind.Panel, onclose, onside = null, extras }: Props = $props();

  const IDS = {
    [HeadKind.Main]: { head: 'chat-head', name: 'chat-name', dock: 'float-back', float: 'chat-float-out' },
    [HeadKind.Panel]: { head: 'panel-head', name: 'panel-title', dock: 'panel-dock', float: 'panel-float' }
  };

  const Dock = $derived(side === PanelSide.Left ? PanelLeft : PanelRight);
  const dockLabel = $derived(dockable ? 'Dock to the side' : 'Two chats are docked already');
</script>

<div class="chat-head" data-testid={IDS[kind].head}>
  {#if onclose}<button type="button" aria-label="Close panel" data-testid="panel-close" onclick={onclose}><X size={14} /></button>{/if}
  <span class="name" data-testid={IDS[kind].name}>{name}</span>
  {@render extras?.()}
  {#if docked}
    <button type="button" title="Float over the page" aria-label="Float over the page" data-testid={IDS[kind].float} onclick={onfloat}><PictureInPicture2 size={14} /></button>
  {:else}
    <button type="button" title={dockLabel} aria-label={dockLabel} data-testid={IDS[kind].dock} disabled={!dockable} onclick={ondock}><Dock size={14} /></button>
  {/if}
  {#if onside}<ChatGrip {onside} />{/if}
</div>

<style>
  .chat-head {
    position: relative;
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    min-width: 0;
    height: var(--sh-head);
    padding: 0 14px 0 22px;
  }

  .chat-head:hover :global([data-chat-grip]) {
    opacity: 1;
  }

  button:not([data-chat-grip]) {
    cursor: pointer;
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: var(--sh-t15);
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h28);
    height: var(--sh-h28);
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  button:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  button:disabled {
    opacity: 0.35;
    cursor: default;
  }
</style>
