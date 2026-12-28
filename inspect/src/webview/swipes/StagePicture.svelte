<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { Motion, OPEN_ON_NOW_MS, Reveal, Side, WIPE_MS, beginWipe, finishWipe, holdNow, pickSide, releaseHold, startCompare, visibleSide } from '../../../../packages/swipe-model/src';

  type Props = { now?: Snippet | null; next: Snippet; held?: boolean; resetKey?: string };

  let { now = null, next, held = false, resetKey = '' }: Props = $props();

  const HOLD_MS = 180;
  const DRIFT_PX = 6;
  const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

  const motion = window.matchMedia?.(REDUCED_MOTION).matches ? Motion.Reduced : Motion.Full;

  let compare = $state(startCompare(motion));
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let origin = { x: 0, y: 0 };
  let looked = false;

  const shown = $derived(now ? visibleSide(compare) : Side.New);
  const paired = $derived(now !== null);

  $effect(() => {
    void resetKey;
    void paired;
    untrack(() => (compare = startCompare(motion)));
  });

  $effect(() => {
    if (!now || compare.reveal === Reveal.Resting) {
      return;
    }
    const opening = compare.reveal === Reveal.Opening;
    const timer = setTimeout(() => (compare = opening ? beginWipe(compare) : finishWipe(compare)), opening ? OPEN_ON_NOW_MS : WIPE_MS);

    return () => clearTimeout(timer);
  });

  $effect(() => {
    const on = held;
    untrack(() => {
      if (on) {
        compare = holdNow(compare);
      } else if (compare.holding) {
        compare = releaseHold(compare);
      }
    });
  });

  function press(event: PointerEvent) {
    origin = { x: event.clientX, y: event.clientY };
    looked = false;
    if (now) {
      holdTimer = setTimeout(() => ((compare = holdNow(compare)), (looked = true)), HOLD_MS);
    }
  }

  function drift(event: PointerEvent) {
    if (holdTimer && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > DRIFT_PX) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
  }

  function click(event: MouseEvent) {
    if (looked) {
      event.stopPropagation();
      looked = false;
    }
  }

  function release() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (compare.holding) {
      compare = releaseHold(compare);
    }
  }
</script>

<div class="stage">
  <div class="frame" role="presentation" data-side={shown} onpointerdown={press} onpointermove={drift} onclickcapture={click} onpointerup={release} onpointerleave={release} onpointercancel={release}>
    {#if now}
      <div class="layer">{@render now()}</div>
    {/if}
    <div class="layer new" class:hidden={shown === Side.Now} style:--wipe="{WIPE_MS}ms">{@render next()}</div>
  </div>
  {#if now}
    <div class="switch" role="group" aria-label="Now or New">
      <button type="button" aria-pressed={shown === Side.Now} data-testid="swipe-now" onclick={() => (compare = pickSide(compare, Side.Now))}>Now</button>
      <button type="button" aria-pressed={shown === Side.New} data-testid="swipe-new" onclick={() => (compare = pickSide(compare, Side.New))}>New</button>
    </div>
  {/if}
</div>

<style>
  .stage {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 0;
  }

  .frame {
    position: relative;
    flex: 1;
    width: 100%;
    min-height: 0;
    overflow: hidden;
    border-radius: 24px;
    background: #0a0a0a;
    box-shadow: 0 18px 30px rgb(0 0 0 / 0.5);
  }

  .layer {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: #0a0a0a;
  }

  .new {
    clip-path: inset(0 0 0 0);
    transition: clip-path var(--wipe) cubic-bezier(0.65, 0, 0.35, 1);
  }

  .new.hidden {
    clip-path: inset(0 100% 0 0);
  }

  .switch {
    display: flex;
    flex: none;
    gap: 2px;
    padding: 2px;
    border-radius: 999px;
    background: rgb(8 8 8 / 0.68);
  }

  button {
    height: 28px;
    min-width: 56px;
    padding: 0 12px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: #a6a6a6;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }

  button[aria-pressed='true'] {
    background: rgb(255 255 255 / 0.18);
    color: #fff;
  }

  @media (prefers-reduced-motion: reduce) {
    .new {
      transition: none;
    }
  }
</style>
