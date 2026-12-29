<script lang="ts">
  import MessagesSquare from '@lucide/svelte/icons/messages-square';
  import type { ChatActivity } from './chats-dot';

  let { onchats, activity = null }: { onchats: () => void; activity?: ChatActivity | null } = $props();
</script>

<button type="button" class="bar-button chats" title="All chats" aria-label="All chats" data-testid="all-chats-open" onclick={onchats}><MessagesSquare size={14} />{#if activity}<i class="activity {activity}" data-testid="chats-activity" aria-label="A chat is {activity}"></i>{/if}</button>

<style>
  .bar-button {
    -webkit-app-region: no-drag;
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
</style>
