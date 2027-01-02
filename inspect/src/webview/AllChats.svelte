<script lang="ts">
  import { onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import X from '@lucide/svelte/icons/x';
  import Plus from '@lucide/svelte/icons/plus';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Download from '@lucide/svelte/icons/download';
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import { ToHost, type ChatRow, type HostMessage } from '../messages';
  import PersonaAvatar from './PersonaAvatar.svelte';
  import ImportDialog from './ImportDialog.svelte';
  import { agoOf } from './ai-view';
  import { PanelSide, faceSeed, openBeside, searchChats } from './chat-panels';
  import { chatDock } from './float-bar.svelte';
  import { nameOf } from './chat-face';
  import { ChatSide } from '../view-places';
  import { chatPanels } from './chat-panels-state.svelte';
  import { openChats } from './open-chats.svelte';
  import OpenMark from './OpenMark.svelte';
  import { joinGroup } from './chat-rail.svelte';

  type Props = { chats: ChatRow[]; current: string | null; agent: string | null; onpick: (chat: string) => void; onnew: () => void; onclose: () => void; tohost: (message: HostMessage) => void };

  const FACE_PX = 36;

  let { chats, current, agent, onpick, onnew, onclose, tohost }: Props = $props();

  let query = $state('');
  let renaming = $state<string | null>(null);
  let draft = $state('');
  let importOpen = $state(false);
  let now = $state(Date.now());
  let field = $state<HTMLInputElement>();
  let quiet = $state(!document.activeElement?.matches(':focus-visible'));

  const rows = $derived(searchChats(chats, query));

  onMount(() => {
    now = Date.now();
    field?.focus();
  });

  function choose(chat: string) {
    onpick(chat);
    onclose();
  }

  function beside(chat: string) {
    chatPanels.set(openBeside(chatPanels.layout, chat, chatDock.side === ChatSide.Left ? PanelSide.Left : PanelSide.Right));
    joinGroup(chat, current);
    onclose();
  }

  function commit() {
    if (renaming) {
      tohost({ kind: ToHost.AiRename, chat: renaming, title: draft });
    }
    renaming = null;
  }

  function key(event: KeyboardEvent) {
    quiet = false;
    if (event.key !== 'Escape') {
      return;
    }
    event.stopPropagation();
    onclose();
  }
</script>

<div class="all-chats" role="dialog" tabindex="-1" aria-label="All chats" data-testid="all-chats" transition:fly={{ y: 12, duration: 180 }} onkeydown={key}>
  <header>
    <span class="grow">All chats</span>
    <button type="button" class="icon" aria-label="Import conversation" data-testid="all-chats-import" onclick={() => (importOpen = true)}><Download size={15} /></button>
    <button type="button" class="icon" aria-label="New chat" data-testid="all-chats-new" onclick={() => (onnew(), onclose())}><Plus size={16} /></button>
    <button type="button" class="icon" aria-label="Close" data-testid="all-chats-close" onclick={onclose}><X size={16} /></button>
  </header>
  <input bind:this={field} class:quiet bind:value={query} type="search" placeholder="Search chats" aria-label="Search chats" data-testid="all-chats-search" />
  <ul>
    {#each rows as chat (chat.id)}
      <li class:on={chat.id === current}>
        {#if renaming === chat.id}
          <!-- svelte-ignore a11y_autofocus -->
          <input class="rename" bind:value={draft} autofocus aria-label="Chat name" onblur={commit} onkeydown={(event) => event.key === 'Enter' && commit()} />
        {:else}
          {@const elsewhere = openChats.taken(chat.id, current)}
          <button type="button" class="row" data-testid="all-chats-row" data-chat={chat.id} disabled={elsewhere} aria-disabled={elsewhere} onclick={() => choose(chat.id)}>
            <PersonaAvatar seed={faceSeed(chat.id)} size={FACE_PX} busy={chat.running} />
            <span class="text">
              <span class="name">{nameOf(chats, chat.id)}</span>
              <span class="last">{(!chat.named && chat.title) || (chat.last ?? '')}</span>
            </span>
            <span class="ago">{agoOf(now, chat.updatedAt)}</span>
            {#if elsewhere}<OpenMark />{/if}
          </button>
          <span class="acts">
            <button type="button" class="icon" aria-label="Open beside" data-testid="all-chats-beside" disabled={openChats.taken(chat.id, null)} aria-disabled={openChats.taken(chat.id, null)} onclick={() => beside(chat.id)}><Columns2 size={14} /></button>
            <button type="button" class="icon" aria-label="Rename chat" data-testid="all-chats-rename" onclick={() => ((renaming = chat.id), (draft = chat.title))}><Pencil size={14} /></button>
            <button type="button" class="icon" aria-label="Delete chat" data-testid="all-chats-delete" onclick={() => tohost({ kind: ToHost.AiDelete, chat: chat.id })}><Trash2 size={14} /></button>
          </span>
        {/if}
      </li>
    {:else}
      <li class="none">No chats</li>
    {/each}
  </ul>
</div>

{#if importOpen}
  <ImportDialog {agent} {tohost} onclose={() => (importOpen = false)} />
{/if}

<style>
  .all-chats {
    position: absolute;
    inset: 0;
    z-index: 30;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px;
    border-radius: inherit;
    background: var(--chat-surface, #141416);
    color: #fff;
    font-size: 13px;
    -webkit-app-region: no-drag;
  }

  header {
    display: flex;
    align-items: center;
    gap: 2px;
    padding-left: 4px;
    font-weight: 600;
  }

  .grow {
    flex: 1;
  }

  input {
    box-sizing: border-box;
    width: 100%;
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.08);
    color: #fff;
    font: inherit;
  }

  input.quiet {
    outline: none;
    box-shadow: none;
  }

  ul {
    flex: 1;
    min-height: 0;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  li {
    position: relative;
    display: flex;
    align-items: center;
    border-radius: 10px;
  }

  li:hover,
  li.on {
    background: rgba(255, 255, 255, 0.07);
  }

  .row {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding: 6px 8px;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .name,
  .last {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .last,
  .ago,
  .none {
    color: rgba(255, 255, 255, 0.55);
    font-size: 12px;
  }

  .none {
    padding: 12px 8px;
  }

  .acts {
    position: absolute;
    right: 4px;
    display: flex;
    gap: 2px;
    border-radius: 8px;
    background: #26262a;
    opacity: 0;
    pointer-events: none;
  }

  li:hover .acts,
  li:focus-within .acts {
    opacity: 1;
    pointer-events: auto;
  }

  .icon {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: #fff;
    cursor: pointer;
  }

  .icon:hover {
    background: rgba(255, 255, 255, 0.1);
  }

  .row:disabled {
    cursor: default;
  }

  .icon:disabled,
  .row:disabled > :global(:not(.open-mark)) {
    opacity: 0.35;
    cursor: default;
  }
</style>
