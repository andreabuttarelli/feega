<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import type { Entered } from '../host/agent-runs/entry';
  import type { AgentDef } from '../agents/agent-def';
  import type { RunView } from '../host/agent-runs/run-view';
  import type { ChatRow } from '../messages';
  import { SwitchPhase, type TreeSwitch } from '../host/tree-switch';
  import AgentAvatar from './AgentAvatar.svelte';
  import { Badge } from './agent-badge';
  import { switchLook, switchMessage, type SwitchLook } from './switch-message';
  import { intensityAt, isOver, type Timeline } from './switch-timeline';

  type Props = { switching: TreeSwitch; runs?: Pick<RunView, 'id' | 'agent' | 'chat'>[]; entered?: Entered | null; chats?: Pick<ChatRow, 'id' | 'slug'>[]; defs?: Pick<AgentDef, 'slug' | 'name' | 'provider'>[] };

  let { switching, runs = [], entered = null, chats = [], defs = [] }: Props = $props();

  const AVATAR_PX = 56;

  let shown = $state(false);
  let message = $state('');
  let look = $state<SwitchLook | null>(null);
  let intensity = $state(0);

  let line: Timeline | null = null;
  let frame = 0;

  const moving = $derived(switching.phase === SwitchPhase.Moving);

  function tick(now: number) {
    if (!line) {
      return;
    }

    intensity = Math.min(1, intensityAt(line, now));
    if (isOver(line, now)) {
      finish();

      return;
    }

    frame = requestAnimationFrame(tick);
  }

  function begin() {
    cancelAnimationFrame(frame);
    line = { startedAt: performance.now(), endedAt: null };
    look = switchLook(switching.run, runs, entered, chats, defs);
    message = switchMessage(switching.run, look, entered);
    shown = true;
    frame = requestAnimationFrame(tick);
  }

  function end() {
    if (line && line.endedAt === null) {
      line = { ...line, endedAt: performance.now() };
    }
  }

  function finish() {
    line = null;
    shown = false;
    intensity = 0;
  }

  $effect(() => {
    if (moving) {
      untrack(begin);

      return;
    }

    end();
  });

  onDestroy(() => cancelAnimationFrame(frame));
</script>

{#if shown}
  <div class="veil" data-testid="switch-veil" role="status" style={`--p: ${intensity}`}>
    <div class="card">
      {#if look}
        <AgentAvatar seed={look.seed} provider={look.provider} label={look.provider} size={AVATAR_PX} badge={Badge.Hidden} busy />
      {/if}
      <p class="message" data-testid="switch-veil-text">{message}</p>
      <span class="track" aria-hidden="true"><span class="bar"></span></span>
    </div>
  </div>
{/if}

{#if switching.phase === SwitchPhase.Failed && switching.run === null}
  <div class="error" data-testid="switch-error" role="alert">{switching.error}</div>
{/if}

<style>
  .veil {
    position: fixed;
    inset: 0;
    z-index: 70;
    display: grid;
    place-items: center;
    pointer-events: none;
    background: rgb(0 0 0 / calc(var(--p) * 0.35));
  }

  .card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--ui-space-4, 12px);
    width: 240px;
    padding: var(--ui-space-6, 20px);
    border: 1px solid var(--ui-border, rgb(255 255 255 / 0.08));
    border-radius: var(--ui-radius-lg, 12px);
    box-shadow: 0 24px 64px rgb(0 0 0 / 0.4);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm, 13px);
    opacity: var(--p);
    transform: scale(calc(0.96 + var(--p) * 0.04));
  }

  .message {
    margin: 0;
    font-weight: 600;
    text-align: center;
  }

  .track {
    position: relative;
    width: 100%;
    height: 2px;
    overflow: hidden;
    border-radius: 1px;
    background: var(--ui-input);
  }

  .bar {
    position: absolute;
    inset: 0 auto 0 0;
    width: 40%;
    border-radius: 1px;
    background: var(--ui-accent);
    animation: slide 1.1s cubic-bezier(0.65, 0, 0.35, 1) infinite;
  }

  @keyframes slide {
    from {
      transform: translateX(-100%);
    }

    to {
      transform: translateX(250%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bar {
      width: 100%;
      animation: none;
      opacity: 0.5;
    }
  }

  .error {
    position: absolute;
    top: 8px;
    left: 50%;
    z-index: 29;
    transform: translateX(-50%);
    padding: 6px 12px;
    border: 1px solid var(--ui-danger, #d33);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: var(--ui-text-sm, 13px);
  }
</style>
