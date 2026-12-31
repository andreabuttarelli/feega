<script lang="ts">
  import type { Snippet } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import PictureInPicture2 from '@lucide/svelte/icons/picture-in-picture-2';
  import AgentHead from './AgentHead.svelte';
  import ChatGrip from './ChatGrip.svelte';
  import { HeadKind } from './head-kind';
  import { PanelSide } from './chat-panels';
  import type { ChatSide } from '../view-places';
  import type { HostMessage } from '../messages';

  type Props = { chat: string | null; tohost: (message: HostMessage) => void; name: string; side: PanelSide; docked: boolean; dockable: boolean; alone?: boolean; ondock: () => void; onfloat: () => void; kind?: HeadKind; onclose?: () => void; onside?: ((side: ChatSide) => void) | null; extras?: Snippet };

  let { chat, tohost, name, side, docked, dockable, alone = false, ondock, onfloat, kind = HeadKind.Panel, onclose, onside = null, extras }: Props = $props();

  const IDS = {
    [HeadKind.Main]: { head: 'chat-head', name: 'chat-name', dock: 'float-back', float: 'chat-float-out' },
    [HeadKind.Panel]: { head: 'panel-head', name: 'panel-title', dock: 'panel-dock', float: 'panel-float' }
  };

  const Dock = $derived(side === PanelSide.Left ? PanelLeft : PanelRight);
  const dockLabel = $derived(dockable ? 'Dock to the side' : 'Two chats are docked already');
</script>

<div class="chat-head" data-testid={IDS[kind].head}>
  <div class="lead">
    {#if onclose}<button type="button" aria-label="Close panel" data-testid="panel-close" onclick={onclose}><X size={14} /></button>{/if}
  </div>
  <AgentHead {chat} {name} nameId={IDS[kind].name} {tohost} />
  <div class="tail">
    {@render extras?.()}
    {#if alone}{:else if docked}
      <button type="button" title="Float over the page" aria-label="Float over the page" data-testid={IDS[kind].float} onclick={onfloat}><PictureInPicture2 size={14} /></button>
    {:else}
      <button type="button" title={dockLabel} aria-label={dockLabel} data-testid={IDS[kind].dock} disabled={!dockable} onclick={ondock}><Dock size={14} /></button>
    {/if}
  </div>
  {#if onside && !alone}<ChatGrip {onside} />{/if}
</div>

<style>
  .chat-head {
    --grip-room: 8px;
    position: relative;
    display: grid;
    flex: 1;
    grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr);
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    min-width: 0;
    height: calc(var(--sh-head) + var(--grip-room));
    padding: var(--grip-room) 14px 0;
  }

  .chat-head:hover :global([data-chat-grip]) {
    opacity: 1;
  }

  .lead,
  .tail {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .tail {
    justify-content: flex-end;
  }

  .lead button,
  .tail button {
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

  .lead button:hover,
  .tail button:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .tail button:disabled {
    opacity: 0.35;
    cursor: default;
  }
</style>
