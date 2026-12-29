<script lang="ts">
  import type { Snippet } from 'svelte';
  import { LogoPlace } from './logo-menu';
  import type { Folder } from './who-working';
  import { report } from './desk-state.svelte';
  import Layers from '@lucide/svelte/icons/layers';
  import { count, start, toggle, ui } from './swipes/swipe-deck.svelte';
  import { onMount } from 'svelte';
  import PeerAvatars from './PeerAvatars.svelte';
  import { presence } from './header-presence.svelte';
  import { chatDock, floatBar } from './float-bar.svelte';
  import ChatGrip from './ChatGrip.svelte';
  import type { ChatActivity } from './chats-dot';
  import MessagesSquare from '@lucide/svelte/icons/messages-square';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import { ChatSide } from '../view-places';

  type Props = { project: string; folders: Folder[]; logo?: Snippet<[LogoPlace]>; branch?: Snippet; apps?: Snippet; update?: Snippet; onchats?: () => void; activity?: ChatActivity | null };

  let { project, folders, logo, branch, apps, update, onchats, activity = null }: Props = $props();
  onMount(start);

  const Dock = $derived(chatDock.side === ChatSide.Left ? PanelLeft : PanelRight);

  const working = $derived(folders.filter((folder) => folder.doing !== null));

  $effect(() => report({ working: working.length > 0, waiting: count() }));
</script>

<header class="head" class:floating={floatBar.on} class:draggable={chatDock.onside !== null} data-testid="chat-header">
  {#if logo}<span class="mark-slot" data-testid="header-logo">{@render logo(LogoPlace.Header)}</span>{/if}
  {#if apps}{@render apps()}{:else}<h1 class="name" data-testid="project-name">{project}</h1>{/if}
  {@render branch?.()}
  {#if presence.viewOnly}<span class="view-only" data-testid="header-view-only">view only</span>{/if}
  <span class="grow"></span>
  {#if presence.peers.length && presence.me && presence.jump}<PeerAvatars peers={presence.peers} me={presence.me} onjump={presence.jump} />{/if}
  {@render update?.()}
  {#if count() > 0}<button type="button" class="stack" class:on={ui.dot} aria-pressed={ui.open} aria-label="{count()} waiting for you" data-testid="swipes-count" onclick={toggle}><Layers size={15} />{count()}{#if ui.dot}<i class="dot" data-testid="swipes-dot"></i>{/if}</button>{/if}
  {#if onchats}<button type="button" class="bar-button chats" title="All chats" aria-label="All chats" data-testid="all-chats-open" onclick={onchats}><MessagesSquare size={14} />{#if activity}<i class="activity {activity}" data-testid="chats-activity" aria-label="A chat is {activity}"></i>{/if}</button>{/if}
  {#if floatBar.on}
    <button type="button" class="bar-button" aria-label="Back to the side" data-testid="float-back" onclick={floatBar.onback}><Dock size={14} /></button>
  {/if}
  {#if chatDock.onside}<ChatGrip onside={chatDock.onside} />{/if}
</header>

<style>
  .view-only {
    margin-left: 10px;
    color: var(--ui-text-3);
    font-size: 14px;
  }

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

  .head > .name {
    flex-shrink: 1;
  }

  .head > :global(.avatars) {
    --topbar-control-h: min(var(--sh-stack), var(--sh-h28));
    --avatar-text: 9px;
    --avatar-over: 4px;
  }

  .head :global(.project-trigger) {
    width: auto;
    height: var(--sh-h32);
    margin: 0;
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--ui-text-2);
    font-size: var(--sh-t15);
    font-weight: 500;
  }

  .head :global(.project-trigger:hover),
  .head :global(.project-trigger[data-state='open']) {
    background: var(--sh-card);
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

  .mark-slot {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h32);
    height: var(--sh-h32);
  }

  .grow {
    flex: 1;
    align-self: stretch;
    min-width: 0;
    -webkit-app-region: drag;
  }

  .name {
    flex: 0 1 auto;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t15);
    font-weight: 500;
    line-height: 1.2;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chats {
    position: relative;
  }

  .activity {
    position: absolute;
    top: 3px;
    right: 3px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #1f5eff;
  }

  .activity.waiting {
    background: #ff5100;
  }

  .stack {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: var(--sh-stack);
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: var(--sh-card);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t13);
    cursor: pointer;
  }

  .stack.on {
    background: var(--sh-warm);
    color: #fff;
  }

  .dot {
    position: absolute;
    top: -2px;
    right: -2px;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: var(--sh-warm);
    box-shadow: 0 0 0 2px var(--sh-panel);
  }
</style>
