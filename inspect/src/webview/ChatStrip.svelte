<script lang="ts">
  import Menu from '@lucide/svelte/icons/menu';
  import type { ChatRow } from '../messages';
  import { QUICK_ASK_SLUG } from '../agents/agent-def';
  import PersonaAvatar from './PersonaAvatar.svelte';
  import { tilesOf } from './chat-panels';
  import { chatPanels } from './chat-panels-state.svelte';

  type Props = { chats: ChatRow[]; current: string | null; onpick: (chat: string) => void; onall?: () => void };

  const FACE_PX = 40;
  const NEW_CHAT = 'New chat';

  let { chats, current, onpick, onall }: Props = $props();

  const tiles = $derived(tilesOf(chats, chatPanels.layout.opened, current));
</script>

{#if tiles.length > 0 || onall}
  <div class="strip" data-testid="chat-strip">
    <div class="tiles">
      {#each tiles as chat (chat.id)}
        <button type="button" class="tile" class:on={chat.id === current} title={chat.title || NEW_CHAT} data-testid="chat-tile" data-chat={chat.id} aria-pressed={chat.id === current} onclick={() => onpick(chat.id)}>
          <PersonaAvatar seed={chat.slug ?? QUICK_ASK_SLUG} size={FACE_PX} busy={chat.running} />
          <span class="name">{chat.title || NEW_CHAT}</span>
          {#if chat.running}<span class="dot" data-testid="chat-tile-working" aria-label="Working"></span>{/if}
        </button>
      {/each}
    </div>
    {#if onall}
      <button type="button" class="all" aria-label="All chats" data-testid="all-chats-open" onclick={onall}><Menu size={16} /></button>
    {/if}
  </div>
{/if}

<style>
  .strip {
    display: flex;
    flex: none;
    align-items: flex-start;
    gap: 4px;
    padding: 4px 8px;
  }

  .tiles {
    display: flex;
    flex: 1;
    gap: 4px;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .tile {
    position: relative;
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: 68px;
    padding: 6px 4px;
    border: 0;
    border-radius: 12px;
    background: none;
    color: var(--ui-text-dim, rgba(255, 255, 255, 0.6));
    font: inherit;
    font-size: 11px;
    cursor: pointer;
    transition: background-color 0.15s;
  }

  .tile:hover {
    background: rgba(255, 255, 255, 0.05);
  }

  .tile.on {
    background: rgba(255, 255, 255, 0.11);
    color: #fff;
  }

  .name {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dot {
    position: absolute;
    top: 6px;
    right: 12px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #ff5100;
  }

  .all {
    display: grid;
    flex: none;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: #fff;
    cursor: pointer;
  }

  .all:hover {
    background: rgba(255, 255, 255, 0.08);
  }
</style>
