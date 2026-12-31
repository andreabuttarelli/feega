<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import { ToHost, type HostMessage, type Rect } from '../messages';
  import { DropdownMenu } from 'bits-ui';
  import { shownDefName } from './chat-face';
  import { QUICK_ASK_SLUG, type AgentDef } from '../agents/agent-def';
  import AgentAvatar from './AgentAvatar.svelte';
  import type { AcpId } from '../host/ai/acp-agents';
  import { ai, aiSaid } from './ai-state.svelte';
  import { quickAsk } from './quick-ask-state.svelte';
  import { defaultAgent } from './ai-view';
  import { Phase, QUICK_ASK_COPIED, QUICK_ASK_FAILED, QUICK_ASK_PLACEHOLDER, phaseOf, placeOf, promptOf, type Pending } from './quick-ask';

  type Props = {
    rect: Rect | null;
    scale: number;
    hidden: boolean;
    selection: string;
    focusTick: number;
    defs?: AgentDef[];
    slug?: string;
    onslug?: (slug: string) => void;
    context: string | null;
    tohost: (message: HostMessage) => void;
    oncopy: (text: string) => void;
    onnote: (text: string) => void;
    onchat?: (text: string, context: string | null) => boolean;
  };

  const FIELD_MAX_PX = 120;

  let { rect, scale, hidden, selection, focusTick, defs = [], slug = QUICK_ASK_SLUG, onslug = () => undefined, context, tohost, oncopy, onnote, onchat = () => false }: Props = $props();

  let text = $state('');
  let openFor = $state<string | null>(null);
  let input = $state<HTMLTextAreaElement>();
  let layer = $state<HTMLElement>();
  let clearance = $state(0);
  let ask = $state<{ text: string; context: string | null; pending: Pending } | null>(null);

  const empty = $derived(text.trim() === '');
  const visible = $derived(rect !== null && !hidden && openFor === selection);
  const chosen = $derived(defs.find((def) => def.slug === slug) ?? defs[0] ?? null);
  const place = $derived(rect ? placeOf(rect, scale, clearance) : null);

  function measureLabel() {
    if (!layer || !rect) {
      clearance = 0;
      return;
    }
    const tops = [...(layer.parentElement?.querySelectorAll('.picked .tags') ?? [])].map((tag) => tag.getBoundingClientRect().top);
    if (tops.length === 0) {
      clearance = 0;
      return;
    }
    clearance = Math.max(0, rect.y * scale - (Math.min(...tops) - layer.getBoundingClientRect().top));
  }

  $effect(() => {
    void rect;
    void scale;
    void selection;
    void tick().then(measureLabel);
  });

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
      openFor = selection;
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
        quickAsk.thread = step.thread;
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
    const sent = onchat(instruction, context);
    openFor = null;
    text = '';
    if (sent) {
      return;
    }
    if (agent === null) {
      oncopy(promptOf(instruction, context));
      onnote(QUICK_ASK_COPIED);
      return;
    }
    ask = { text: instruction, context, pending: { before: ai.chat, thread: null } };
    const provider = chosen && ai.agents.some((one) => one.id === chosen.provider && one.installed) ? chosen.provider : agent;
    tohost({ kind: ToHost.AiStart, agent: provider as AcpId, slug: chosen?.slug ?? QUICK_ASK_SLUG });
  }

  function close() {
    openFor = null;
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
</script>

<div class="layer" bind:this={layer}>
  {#if visible && place}
    <div class="quick-ask" data-testid="quick-ask" data-side={place.side} style={`--centre:${place.centre}px;--top:${place.top}px`}>
      <span class="glow-clip"><span class="glow"></span></span>
      <div class="inner">
        {#if chosen}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger>
              {#snippet child({ props })}
                <button {...props} type="button" class="who" aria-label={`Agent: ${chosen.name}`} title={chosen.name} data-testid="quick-ask-agent"><AgentAvatar seed={chosen.slug} provider={chosen.provider} label={chosen.provider} size={22} /></button>
              {/snippet}
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content class="quick-menu" side="top" sideOffset={6} collisionPadding={8} data-testid="quick-ask-agents">
                {#each defs as def (def.slug)}
                  <DropdownMenu.Item class="quick-menu-item" data-testid="quick-ask-agent-option" data-slug={def.slug} onSelect={() => onslug(def.slug)}><AgentAvatar seed={def.slug} provider={def.provider} label={def.provider} size={18} />{shownDefName(def)}</DropdownMenu.Item>
                {/each}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        {/if}
        <textarea bind:this={input} bind:value={text} rows="1" data-testid="quick-ask-input" placeholder={QUICK_ASK_PLACEHOLDER} aria-label={QUICK_ASK_PLACEHOLDER} {onkeydown}></textarea>
        <button type="button" class="send" data-testid="quick-ask-send" aria-label="Send" disabled={empty} onclick={submit}><ArrowUp size={14} /></button>
      </div>
    </div>
  {/if}
</div>

<style>
  .who {
    display: grid;
    place-items: center;
    flex: none;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }

  :global(.quick-menu) {
    z-index: 45;
    min-width: 160px;
    padding: 4px;
    border-radius: var(--ui-radius-md, 8px);
    background: var(--ui-panel);
    border: 1px solid var(--ui-divider);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
  }

  :global(.quick-menu-item) {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  :global(.quick-menu-item[data-highlighted]) {
    background: var(--ui-hover);
  }

  .layer {
    position: absolute;
    inset: 0;
    z-index: 4;
    pointer-events: none;
  }

  .layer > :global(*) {
    pointer-events: auto;
  }

  @property --quick-ask-angle {
    syntax: '<angle>';
    inherits: true;
    initial-value: 0deg;
  }

  .quick-ask {
    --ring: conic-gradient(from var(--quick-ask-angle), transparent 0deg, transparent 180deg, var(--ui-accent) 340deg, transparent 360deg);
    position: absolute;
    top: min(var(--top), calc(100% - 48px));
    left: clamp(8px, calc(var(--centre) - 210px), calc(100% - 428px));
    width: min(420px, calc(100% - 16px));
    box-sizing: border-box;
    padding: 1.5px;
    border-radius: var(--ui-radius-full);
    animation: quick-ask-turn 4s linear infinite;
  }

  .quick-ask::before {
    content: '';
    position: absolute;
    inset: 0;
    padding: 1.5px;
    border-radius: inherit;
    background: var(--ring);
    -webkit-mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    pointer-events: none;
  }

  .glow-clip {
    position: absolute;
    inset: -12px;
    padding: 12px;
    border-radius: 9999px;
    -webkit-mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
    pointer-events: none;
  }

  .glow {
    position: absolute;
    inset: 12px;
    border-radius: var(--ui-radius-full);
    background: var(--ring);
    filter: blur(8px);
    opacity: 0.4;
  }

  .inner {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4.5px 4.5px 4.5px 14px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-panel);
    -webkit-backdrop-filter: blur(24px);
    backdrop-filter: blur(24px);
    color: var(--ui-text);
  }

  @keyframes quick-ask-turn {
    to {
      --quick-ask-angle: 360deg;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .quick-ask {
      animation: none;
    }
  }

  .send {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink, #fff);
    cursor: pointer;
  }

  .send:disabled {
    opacity: 0.35;
    cursor: default;
  }

  textarea {
    flex: 1;
    min-width: 0;
    resize: none;
    align-self: center;
    padding: 0;
    margin: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm, 12px);
    line-height: 20px;
  }
</style>
