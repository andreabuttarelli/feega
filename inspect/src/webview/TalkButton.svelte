<script lang="ts">
  import { onMount } from 'svelte';
  import Mic from '@lucide/svelte/icons/mic';
  import { DictationState, TALK_NOTICES, TalkState, ToHost, ToView, type HostMessage } from '../messages';
  import { request } from './host';
  import type { Ask } from './host-request';
  import { centred } from './centred';
  import { pending } from './pending';
  import { dictation } from './dictation.svelte';
  import { clearLive, live } from './live-text.svelte';
  import { dismissTalk, endTalk, talk } from './talk.svelte';
  import VoiceConsent from './VoiceConsent.svelte';
  import { claimVoiceOffer, closeVoiceOffer, voiceOffer } from './voice-offer.svelte';

  type Props = { tohost: (message: HostMessage) => void; ask?: Ask };

  let { tohost, ask = request }: Props = $props();

  const TICK_MS = 250;
  const NOTICE_MS = 5000;

  const noticeOf = (state: TalkState) => (TALK_NOTICES[state] ? `${TALK_NOTICES[state]}${talk.detail ? `: ${talk.detail}` : ''}` : null);

  const owner = Symbol();
  let seconds = $state(0);
  let sending = $state(false);
  let hovered = $state(false);

  const recording = $derived(talk.state === TalkState.Recording);
  const preparing = $derived(talk.state === TalkState.Preparing);
  const settingUp = $derived(dictation.state === DictationState.SettingUp);
  const downloads = $derived(voiceOffer.owner === owner || voiceOffer.owner === null ? voiceOffer.downloads : []);
  const label = $derived(sending ? 'Sending' : settingUp ? `Setting up${dictation.percent === null ? '' : ` ${dictation.percent}%`}` : 'Talk');
  const clock = $derived(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);

  onMount(() => tohost({ kind: ToHost.DictateProbe }));

  $effect(() => {
    if (settingUp) {
      closeVoiceOffer();
    }
  });

  function accept() {
    closeVoiceOffer();
    tohost({ kind: ToHost.VoiceAccept });
  }

  function decline() {
    closeVoiceOffer();
    tohost({ kind: ToHost.VoiceDecline });
  }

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
    if (talk.state === TalkState.Idle || noticeOf(talk.state)) {
      sending = false;
    }
  });

  $effect(() => {
    if (!noticeOf(talk.state) || hovered) {
      return;
    }
    const timer = setTimeout(dismissTalk, NOTICE_MS);

    return () => clearTimeout(timer);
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
    dismissTalk();
    claimVoiceOffer(owner);
    return ask({ kind: ToHost.TalkStart }, [ToView.Talk, ToView.VoiceOffer], { done: (reply) => reply.kind === ToView.VoiceOffer || (reply.kind === ToView.Talk && reply.state !== TalkState.Preparing) });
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
    {#if recording && live.text}<span class="live" use:centred class:partial={!live.final} role="status" data-testid="talk-live">{live.text}</span>{/if}
    <VoiceConsent {downloads} onaccept={accept} ondecline={decline} />
    {#if dictation.notice}<span class="notice" role="status" data-testid="talk-notice">{dictation.notice}</span>{:else if noticeOf(talk.state)}<span class="notice" use:centred role="status" data-testid="talk-notice" onclick={dismissTalk} onmouseenter={() => (hovered = true)} onmouseleave={() => (hovered = false)}>{noticeOf(talk.state)}</span>{/if}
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
    left: 50%;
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
    left: 50%;
    bottom: calc(100% + 6px);
    width: max-content;
    max-width: 320px;
    padding: 4px 8px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    text-align: center;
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
