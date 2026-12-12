<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { ToHost, type HostMessage, type Rect } from '../messages';
  import type { AcpId } from '../host/ai/acp-agents';
  import { ai, aiSaid } from './ai-state.svelte';
  import { defaultAgent } from './ai-view';
  import { Phase, QUICK_ASK_COPIED, QUICK_ASK_FAILED, QUICK_ASK_PLACEHOLDER, phaseOf, placeOf, promptOf, type Pending } from './quick-ask';

  type Props = {
    rect: Rect | null;
    scale: number;
    hidden: boolean;
    selection: string;
    focusTick: number;
    context: string | null;
    tohost: (message: HostMessage) => void;
    oncopy: (text: string) => void;
    onnote: (text: string) => void;
    onopenchat: () => void;
  };

  const FIELD_MAX_PX = 120;

  let { rect, scale, hidden, selection, focusTick, context, tohost, oncopy, onnote, onopenchat }: Props = $props();

  let text = $state('');
  let closedFor = $state<string | null>(null);
  let input = $state<HTMLTextAreaElement>();
  let ask = $state<{ text: string; context: string | null; pending: Pending } | null>(null);
  let thread = $state<string | null>(null);

  const visible = $derived(rect !== null && !hidden && closedFor !== selection);
  const place = $derived(rect ? placeOf(rect, scale) : null);
  const running = $derived(thread !== null && ai.chats.some((chat) => chat.id === thread && chat.running));

  onMount(() => {
    if (!ai.listed) {
      tohost({ kind: ToHost.AiList });
    }
  });

  $effect(() => {
    void selection;
    untrack(() => (text = ''));
  });

  $effect(() => {
    if (focusTick === 0) {
      return;
    }
    untrack(() => {
      closedFor = null;
      void tick().then(() => input?.focus());
    });
  });

  $effect(() => {
    void text;
    if (!input) {
      return;
    }
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, FIELD_MAX_PX)}px`;
  });

  $effect(() => {
    if (!ask) {
      return;
    }
    const step = phaseOf(ask.pending, { chat: ai.chat, state: ai.state });
    untrack(() => {
      if (!ask) {
        return;
      }
      if (step.phase === Phase.Abandon) {
        ask = null;
        onnote(QUICK_ASK_FAILED);
        return;
      }
      if (step.thread !== ask.pending.thread) {
        ask.pending = { ...ask.pending, thread: step.thread };
      }
      if (step.phase === Phase.Send) {
        aiSaid(ask.text, ask.context);
        tohost({ kind: ToHost.AiSend, text: ask.text, context: ask.context, images: [] });
        thread = step.thread;
        ask = null;
      }
    });
  });

  function submit() {
    const instruction = text.trim();
    if (!instruction) {
      return;
    }
    const agent = defaultAgent(ai.agents, ai.chats);
    closedFor = selection;
    text = '';
    if (agent === null) {
      oncopy(promptOf(instruction, context));
      onnote(QUICK_ASK_COPIED);
      return;
    }
    ask = { text: instruction, context, pending: { before: ai.chat, thread: null } };
    tohost({ kind: ToHost.AiStart, agent: agent as AcpId });
  }

  function close() {
    closedFor = selection;
    text = '';
    input?.blur();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.isComposing) {
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  function openChat() {
    if (thread !== null) {
      tohost({ kind: ToHost.AiOpen, chat: thread });
    }
    onopenchat();
  }
</script>

{#if visible && place}
  <div class="quick-ask" data-testid="quick-ask" data-side={place.side} style={`left:${place.left}px;top:${place.top}px`}>
    <Sparkles size={14} />
    <textarea bind:this={input} bind:value={text} rows="1" data-testid="quick-ask-input" placeholder={QUICK_ASK_PLACEHOLDER} aria-label={QUICK_ASK_PLACEHOLDER} {onkeydown}></textarea>
  </div>
{/if}

{#if running}
  <button type="button" class="running" data-testid="quick-ask-running" title="Open the agent chat" onclick={openChat}>
    <span class="spin"><LoaderCircle size={14} /></span>
    Agent working
  </button>
{/if}

<style>
  .quick-ask {
    position: absolute;
    z-index: 4;
    display: flex;
    align-items: flex-start;
    gap: 8px;
    width: 300px;
    padding: 8px 10px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.15);
    color: var(--ui-text-muted, var(--ui-text));
  }

  .quick-ask :global(svg) {
    flex: none;
    margin-top: 2px;
  }

  textarea {
    flex: 1;
    min-width: 0;
    resize: none;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm, 12px);
    line-height: 1.4;
  }

  .running {
    position: absolute;
    left: 12px;
    bottom: 12px;
    z-index: 4;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-float);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 4px 12px rgb(0 0 0 / 0.15);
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
</style>
