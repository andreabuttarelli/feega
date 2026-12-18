<script lang="ts">
  import { onMount } from 'svelte';
  import Mic from '@lucide/svelte/icons/mic';
  import { DictationState, ToHost, type HostMessage } from '../messages';
  import { dictation } from './dictation.svelte';
  import { withDictated } from './dictation-text';
  import { clearLive, live } from './live-text.svelte';

  type Props = { text: string; tohost: (message: HostMessage) => void };

  let { text = $bindable(), tohost }: Props = $props();

  const TIP = 'Dictation runs on your computer, in any language';

  const NOTICES: Partial<Record<DictationState, string>> = {
    [DictationState.Preparing]: 'Preparing dictation…',
    [DictationState.Listening]: 'Listening…',
    [DictationState.Transcribing]: 'Transcribing…',
    [DictationState.Denied]: 'Microphone or speech access is off. Allow "Feega Dictation" in System Settings, Privacy & Security.',
    [DictationState.Failed]: 'Dictation could not start.'
  };

  let before = '';
  let waiting = false;

  const active = $derived(dictation.state === DictationState.Preparing || dictation.state === DictationState.Listening || dictation.state === DictationState.Transcribing);
  const listening = $derived(dictation.state === DictationState.Listening);

  onMount(() => tohost({ kind: ToHost.DictateProbe }));

  $effect(() => {
    const { text: spoken, final } = live;
    if (waiting && spoken) {
      waiting = !final;
      text = withDictated(before, spoken);
    }
  });

  $effect(() => {
    if (!active) {
      waiting = false;
    }
  });

  function toggle() {
    if (dictation.state === DictationState.Transcribing) {
      return;
    }
    if (active) {
      tohost({ kind: ToHost.DictateStop });
      return;
    }
    before = text;
    dictation.text = '';
    clearLive();
    waiting = true;
    tohost({ kind: ToHost.DictateStart });
  }

  function onkey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !active) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    tohost({ kind: ToHost.DictateStop });
  }
</script>

<svelte:window onkeydowncapture={onkey} />

{#if dictation.state !== DictationState.Unavailable}
  <span class="mic">
    {#if NOTICES[dictation.state]}
      <span class="notice" class:problem={!active} role="status" data-testid="ai-mic-notice">{NOTICES[dictation.state]}</span>
    {/if}
    <button type="button" class="round" class:on={active} style:--level={dictation.level} aria-label={active ? 'Stop dictation' : 'Dictate'} aria-pressed={active} title={TIP} data-testid="ai-mic" onclick={toggle}>
      <Mic size={14} />
      {#if listening}<span class="ring"></span>{/if}
    </button>
  </span>
{/if}

<style>
  .mic {
    position: relative;
    display: inline-flex;
  }

  .mic :global(.round) {
    position: relative;
  }

  .mic :global(.round.on) {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .ring {
    position: absolute;
    inset: 0;
    border-radius: var(--ui-radius-full);
    box-shadow: 0 0 0 calc(2px + var(--level, 0) * 8px) color-mix(in srgb, var(--ui-accent) 35%, transparent);
    transition: box-shadow 90ms linear;
    pointer-events: none;
  }

  .notice {
    position: absolute;
    right: 0;
    bottom: calc(100% + 6px);
    width: max-content;
    max-width: 260px;
    padding: 4px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input-hover);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
  }

  .notice.problem {
    border-radius: var(--ui-radius-md);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    white-space: normal;
    text-align: left;
  }
</style>
