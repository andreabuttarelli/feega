<script lang="ts">
  import type { Snippet } from 'svelte';
  import { LogoPlace } from './logo-menu';
  import type { Folder } from './who-working';
  import { chatDock, floatBar } from './float-bar.svelte';
  import ChatGrip from './ChatGrip.svelte';
  import ProjectLead from './ProjectLead.svelte';
  import ChatsButton from './ChatsButton.svelte';
  import MainChatExtras from './MainChatExtras.svelte';
  import type { ChatActivity } from './chats-dot';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import { ChatSide } from '../view-places';

  type Props = { project: string; folders: Folder[]; logo?: Snippet<[LogoPlace]>; phone?: Snippet; branch?: Snippet; apps?: Snippet; update?: Snippet; onchats?: () => void; activity?: ChatActivity | null };

  let { project, folders, logo, phone, branch, apps, update, onchats, activity = null }: Props = $props();

  const Dock = $derived(chatDock.side === ChatSide.Left ? PanelLeft : PanelRight);
</script>

<header class="head" class:floating={floatBar.on} class:draggable={chatDock.onside !== null} data-testid="chat-header">
  <ProjectLead {project} {logo} {phone} {branch} {apps} />
  <MainChatExtras {folders} {update}>
    {#snippet between()}<span class="grow"></span>{/snippet}
  </MainChatExtras>
  {#if onchats}<ChatsButton {onchats} {activity} />{/if}
  {#if floatBar.on}
    <button type="button" class="bar-button" aria-label="Back to the side" data-testid="float-back" onclick={floatBar.onback}><Dock size={14} /></button>
  {/if}
  {#if chatDock.onside}<ChatGrip onside={chatDock.onside} />{/if}
</header>

<style>
  .head {
    position: sticky;
    top: 0;
    display: flex;
    z-index: 6;
    flex: none;
    align-items: center;
    gap: 10px;
    height: var(--sh-head);
    min-height: var(--sh-head);
    box-sizing: border-box;
    padding: 0 14px 0 var(--head-left, 22px);
    background: var(--chat-surface);
    -webkit-app-region: drag;
  }

  .head.draggable,
  .head.draggable .grow {
    -webkit-app-region: no-drag;
  }

  .head:hover :global([data-chat-grip]) {
    opacity: 1;
  }

  .head.draggable :global(button:not([data-chat-grip])),
  .head.draggable :global(a),
  .head.draggable :global([role='button']) {
    cursor: pointer;
  }

  .head.floating {
    gap: 6px;
  }

  .head > :global(*) {
    flex-shrink: 0;
  }

  .bar-button {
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

  .bar-button:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .head > :global(*) {
    -webkit-app-region: no-drag;
  }

  .grow {
    flex: 1;
    align-self: stretch;
    min-width: 0;
    -webkit-app-region: drag;
  }
</style>
