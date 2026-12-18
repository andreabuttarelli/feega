<script lang="ts">
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { DictationState, type HostMessage } from '../messages';
  import { dictation } from './dictation.svelte';
  import MicButton from './MicButton.svelte';
  import { PILL } from './pill-place';

  type Props = { onask: (spoken?: string) => void; tohost?: (message: HostMessage) => void };

  let { onask, tohost = null }: Props = $props();

  let spoken = $state('');
  let wasActive = false;

  const active = $derived(dictation.state === DictationState.Preparing || dictation.state === DictationState.Listening);

  $effect(() => {
    const now = active;
    if (wasActive && !now && spoken.trim()) {
      const words = spoken.trim();
      spoken = '';
      onask(words);
    }
    wasActive = now;
  });
</script>

<span class="ring" style="width:{PILL.w}px;height:{PILL.h}px"><span class="body" role="presentation" onpointerdown={(e) => e.stopPropagation()}><button type="button" class="pill" title="Ask your agent to change this element. Its work waits for your approval." data-testid="ask-agent-pill" onclick={(e) => (e.stopPropagation(), onask())}><Sparkles size={12} />Ask agent</button>{#if tohost}<MicButton bind:text={spoken} {tohost} />{/if}</span>{#if active && spoken}<span class="live" data-testid="ask-pill-live">{spoken}</span>{/if}</span>

<style>
  @property --ring-angle {
    syntax: '<angle>';
    inherits: false;
    initial-value: 0deg;
  }

  .ring {
    --ring-tint: color-mix(in srgb, var(--ui-accent) 40%, white);
    position: relative;
    isolation: isolate;
    display: block;
    box-sizing: border-box;
    padding: 1.5px;
    border-radius: 999px;
    background: conic-gradient(from var(--ring-angle), var(--ui-accent), var(--ring-tint), var(--ui-accent));
    animation: ring-turn 5s linear infinite;
  }

  .ring::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: 999px;
    background: inherit;
    filter: blur(8px);
    opacity: 0.3;
    animation: glow-pulse 3.2s ease-in-out infinite;
  }

  .body {
    display: flex;
    align-items: center;
    gap: 4px;
    width: 100%;
    height: 100%;
    padding-right: 4px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ui-text) 9%, var(--ui-panel));
  }

  .live {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    width: max-content;
    max-width: 280px;
    padding: 4px 8px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
  }

  .pill {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 100%;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }

  @keyframes ring-turn {
    to {
      --ring-angle: 360deg;
    }
  }

  @keyframes glow-pulse {
    50% {
      opacity: 0.12;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ring,
    .ring::after {
      animation: none;
    }
  }
</style>
