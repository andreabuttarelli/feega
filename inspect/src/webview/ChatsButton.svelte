<script lang="ts">
  import MessagesSquare from '@lucide/svelte/icons/messages-square';
  import type { ChatActivity } from './chats-dot';

  let { onchats, activity = null, label, expanded }: { onchats: () => void; activity?: ChatActivity | null; label?: string; expanded?: boolean } = $props();
</script>

<button type="button" class="bar-button chats" class:bar-pill={label !== undefined} class:labelled={label !== undefined} title="All chats" aria-expanded={expanded} aria-label="All chats" data-testid="all-chats-open" onclick={onchats}><MessagesSquare size={14} />{#if label}<span class="label">{label}</span>{/if}{#if activity}<i class="activity {activity}" data-testid="chats-activity" aria-label="A chat is {activity}"></i>{/if}</button>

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

  .labelled {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    width: auto;
  }

  .labelled .activity {
    position: static;
    flex: none;
  }
</style>
