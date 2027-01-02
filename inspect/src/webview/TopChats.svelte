<script lang="ts">
  import ChatsButton from './ChatsButton.svelte';
  import type { ChatActivity } from './chats-dot';

  type Props = { shown: boolean; label: string; expanded: boolean; activity?: ChatActivity | null; onchats: () => void; anchor?: HTMLElement | null };

  let { shown, label, expanded, activity = null, onchats, anchor = $bindable(null) }: Props = $props();
</script>

{#if shown}
  <span class="chats-anchor" bind:this={anchor}><ChatsButton {label} {expanded} {activity} {onchats} /></span>
{/if}
