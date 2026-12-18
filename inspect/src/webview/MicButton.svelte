<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Mic from '@lucide/svelte/icons/mic';
  import { DictationState, ToHost, type HostMessage } from '../messages';
  import { dictation } from './dictation.svelte';
  import { withDictated } from './dictation-text';
  import { SPEECH_LANGUAGES } from '../host/dictation/speech-locale';

  type Props = { text: string; tohost: (message: HostMessage) => void };

  let { text = $bindable(), tohost }: Props = $props();

  const TIP = 'Dictation runs on your computer';

  const NOTICES: Partial<Record<DictationState, string>> = {
    [DictationState.Preparing]: 'Preparing dictation…',
    [DictationState.Listening]: 'Listening…',
    [DictationState.Denied]: 'Microphone or speech access is off. Allow "Feega Dictation" in System Settings, Privacy & Security.',
    [DictationState.Failed]: 'Dictation could not start.'
  };

  let before = '';
  let dictating = $state(false);

  const active = $derived(dictation.state === DictationState.Preparing || dictation.state === DictationState.Listening);
  const listening = $derived(dictation.state === DictationState.Listening);

  const code = $derived(dictation.language.split('-')[0].toUpperCase());

  const pickLanguage = (e: Event) => tohost({ kind: ToHost.DictateLanguage, language: (e.currentTarget as HTMLSelectElement).value });

  onMount(() => tohost({ kind: ToHost.DictateProbe }));

  $effect(() => {
    dictation.heard;
    if (untrack(() => dictating)) {
      text = withDictated(before, dictation.text);
    }
  });

  $effect(() => {
    if (!active) {
      dictating = false;
    }
  });

  function toggle() {
    if (active) {
      tohost({ kind: ToHost.DictateStop });
      return;
    }
    before = text;
    dictation.text = '';
    dictating = true;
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
    <span class="language" title="Language you speak">
      <span data-testid="ai-mic-language-label">{code}</span>
      <select value={dictation.language} aria-label="Voice language" data-testid="ai-mic-language" disabled={active} onchange={pickLanguage}>
        {#each SPEECH_LANGUAGES as language (language.locale)}<option value={language.locale}>{language.label}</option>{/each}
      </select>
    </span>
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

  .mic {
    align-items: center;
    gap: 4px;
  }

  .language {
    position: relative;
    padding: 2px 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input-hover);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 500;
  }

  .language select {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
    cursor: pointer;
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
