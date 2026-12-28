<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import PictureInPicture2 from '@lucide/svelte/icons/picture-in-picture-2';
  import ChatGrip from './ChatGrip.svelte';
  import { PanelSide } from './chat-panels';
  import type { ChatSide } from '../view-places';

  type Props = { name: string; side: PanelSide; docked: boolean; dockable: boolean; onclose: () => void; ondock: () => void; onfloat: () => void; onside: (side: ChatSide) => void };

  let { name, side, docked, dockable, onclose, ondock, onfloat, onside }: Props = $props();

  const Dock = $derived(side === PanelSide.Left ? PanelLeft : PanelRight);
  const dockLabel = $derived(dockable ? 'Dock to the side' : 'Two chats are docked already');
</script>

<button type="button" aria-label="Close panel" data-testid="panel-close" onclick={onclose}><X size={14} /></button>
<span class="name" data-testid="panel-title">{name}</span>
{#if docked}
  <button type="button" title="Float over the page" aria-label="Float over the page" data-testid="panel-float" onclick={onfloat}><PictureInPicture2 size={14} /></button>
{:else}
  <button type="button" title={dockLabel} aria-label={dockLabel} data-testid="panel-dock" disabled={!dockable} onclick={ondock}><Dock size={14} /></button>
{/if}
<ChatGrip {onside} />

<style>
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
