<script lang="ts">
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { ToHost, type HostMessage } from '../messages';
  import { ai } from './ai-state.svelte';
  import { quickAsk } from './quick-ask-state.svelte';

  type Props = { tohost: (message: HostMessage) => void; onopenchat: () => void };

  let { tohost, onopenchat }: Props = $props();

  const running = $derived(quickAsk.thread !== null && ai.chats.some((chat) => chat.id === quickAsk.thread && chat.running));

  function open() {
    if (quickAsk.thread !== null) {
      tohost({ kind: ToHost.AiOpen, chat: quickAsk.thread });
    }
    onopenchat();
  }
</script>

{#if running}
  <button type="button" class="running" data-testid="quick-ask-running" title="Open the agent chat" onclick={open}>
    <span class="spin"><LoaderCircle size={13} /></span>
    Agent working
  </button>
{/if}

<style>
  .running {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .spin {
    display: inline-flex;
    animation: quick-ask-spin 1s linear infinite;
  }

  @keyframes quick-ask-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .spin {
      animation: none;
    }
  }
</style>
