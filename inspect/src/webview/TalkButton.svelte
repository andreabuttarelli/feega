<script lang="ts">
  import { onMount } from 'svelte';
  import Mic from '@lucide/svelte/icons/mic';
  import { DictationState, TalkState, ToHost, ToView, type HostMessage } from '../messages';
  import { request } from './host';
  import type { Ask } from './host-request';
  import { pending } from './pending';
  import { dictation } from './dictation.svelte';
  import { clearLive, live } from './live-text.svelte';
  import { endTalk, talk } from './talk.svelte';

  type Props = { tohost: (message: HostMessage) => void; ask?: Ask };

  let { tohost, ask = request }: Props = $props();

  const TICK_MS = 250;

  const NOTICES: Partial<Record<TalkState, string>> = {
    [TalkState.Denied]: 'Allow "Feega Dictation" microphone and speech access in System Settings',
    [TalkState.Failed]: 'Talk could not start',
    [TalkState.Unheard]: 'Could not read your words. Your recording is kept in .feega/talks. Try again'
  };

  let seconds = $state(0);
  let sending = $state(false);

  const recording = $derived(talk.state === TalkState.Recording);
  const preparing = $derived(talk.state === TalkState.Preparing);
  const settingUp = $derived(dictation.state === DictationState.SettingUp);
  const label = $derived(sending ? 'Sending' : settingUp ? `Setting up${dictation.percent === null ? '' : ` ${dictation.percent}%`}` : 'Talk');
  const clock = $derived(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);

  onMount(() => tohost({ kind: ToHost.DictateProbe }));

  $effect(() => {
    if (!recording) {
      seconds = 0;
      return;
    }
    const began = Date.now();
    const timer = setInterval(() => (seconds = Math.floor((Date.now() - began) / 1000)), TICK_MS);

    return () => clearInterval(timer);
  });

  $effect(() => {
    if (talk.state === TalkState.Idle || NOTICES[talk.state]) {
      sending = false;
    }
  });

  function toggle() {
    if (sending || preparing || settingUp) {
      return;
    }
    if (recording) {
      sending = true;
      return ask({ kind: ToHost.TalkStop, events: endTalk() }, [ToView.Talk], { done: (reply) => reply.kind === ToView.Talk && reply.state === TalkState.Idle });
    }
    clearLive();
    return ask({ kind: ToHost.TalkStart }, [ToView.Talk], { done: (reply) => reply.kind === ToView.Talk && reply.state !== TalkState.Preparing });
  }

  function onkey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !recording) {
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    endTalk();
    tohost({ kind: ToHost.TalkCancel });
  }
</script>

<svelte:window onkeydowncapture={onkey} />

{#if dictation.state !== DictationState.Unavailable}
  <span class="talk">
    {#if recording && live.text}<span class="live" class:partial={!live.final} role="status" data-testid="talk-live">{live.text}</span>{/if}
    {#if dictation.notice}<span class="notice" role="status" data-testid="talk-notice">{dictation.notice}</span>{:else if NOTICES[talk.state]}<span class="notice" role="status" data-testid="talk-notice">{NOTICES[talk.state]}</span>{/if}
    <button type="button" class="wide" class:on={recording} aria-pressed={recording} aria-label={recording ? 'Stop talking' : 'Talk to the Designer'} title={recording ? 'Stop and send to the Designer (Esc cancels)' : 'Talk to the Designer while you work'} data-testid="talk-button" use:pending={toggle}>
      {#if recording}
        <span class="dot" data-testid="talk-dot"></span>
        <span class="time" data-testid="talk-timer">{clock}</span>
      {:else}
        <Mic size={13} />
        <span>{label}</span>
      {/if}
    </button>
  </span>
{/if}

<style>
  .talk {
    position: relative;
    display: inline-flex;
  }

  .wide {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: var(--ui-hit);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: transparent;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .wide:hover,
  .wide.on {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .dot {
    display: inline-block;
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-red);
    animation: pulse 1.1s ease-in-out infinite;
  }

  .time {
    font-variant-numeric: tabular-nums;
  }

  .notice {
    position: absolute;
    right: 0;
    bottom: calc(100% + 6px);
    width: max-content;
    max-width: 260px;
    padding: 4px 8px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
  }

  .live {
    position: absolute;
    right: 0;
    bottom: calc(100% + 6px);
    width: max-content;
    max-width: 320px;
    padding: 4px 8px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    text-align: left;
  }

  .live.partial {
    color: var(--ui-text-2);
  }

  @keyframes pulse {
    50% {
      opacity: 0.25;
      transform: scale(0.8);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .dot {
      animation: none;
    }
  }
</style>
