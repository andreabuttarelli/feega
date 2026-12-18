<script lang="ts">
  import { untrack } from 'svelte';
  import Mic from '@lucide/svelte/icons/mic';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { DictationState, ToHost, type HostMessage } from '../messages';
  import { dictation } from './dictation.svelte';
  import { PILL } from './pill-place';

  type Props = { onask: (spoken?: string) => void; tohost?: ((message: HostMessage) => void) | null };

  let { onask, tohost = null }: Props = $props();

  let mine = false;

  const busy = $derived(dictation.state === DictationState.Preparing || dictation.state === DictationState.Listening || dictation.state === DictationState.Transcribing);
  const offered = $derived(tohost !== null && dictation.state !== DictationState.Unavailable);

  $effect(() => {
    dictation.heard;
    untrack(() => {
      if (mine && dictation.text.trim()) {
        mine = false;
        onask(dictation.text.trim());
      }
    });
  });

  $effect(() => {
    if (!busy) {
      mine = false;
    }
  });

  function speak() {
    if (dictation.state === DictationState.Listening) {
      tohost?.({ kind: ToHost.DictateStop });
      return;
    }
    mine = true;
    dictation.text = '';
    tohost?.({ kind: ToHost.DictateStart });
  }
</script>

<span class="ring" style="width:{PILL.w}px;height:{PILL.h}px"><button type="button" class="pill" class:voice={offered} title="Ask your agent to change this element. Its work waits for your approval." data-testid="ask-agent-pill" onpointerdown={(e) => e.stopPropagation()} onclick={(e) => (e.stopPropagation(), onask())}><Sparkles size={12} />Ask agent</button>{#if offered}<button type="button" class="mic" class:on={busy} aria-label={busy ? 'Stop dictation' : 'Ask by voice'} aria-pressed={busy} title="Say what to change" data-testid="ask-pill-mic" onpointerdown={(e) => e.stopPropagation()} onclick={(e) => (e.stopPropagation(), speak())}><Mic size={12} /></button>{/if}</span>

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

  .pill {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ui-text) 9%, var(--ui-panel));
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }

  .pill.voice {
    padding-right: 16px;
  }

  .mic {
    position: absolute;
    top: 50%;
    right: 9px;
    display: flex;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ui-text-2);
    cursor: pointer;
    transform: translateY(-50%);
  }

  .mic.on {
    color: var(--ui-accent);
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
