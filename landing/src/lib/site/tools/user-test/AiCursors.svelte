<script lang="ts">
  import { onMount } from 'svelte';
  import { CURSORS, frameAt, type Frame } from './cursors';

  const PERCENT = 100;
  const RIPPLE_GROWTH = 36;

  let root: HTMLDivElement;

  let frames: Frame[] = $state(CURSORS.map((c) => frameAt(c, 0, true)));

  onMount(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    let raf = 0;
    let visible = false;
    let origin = 0;
    let elapsed = 0;

    const tick = (now: number) => {
      origin ||= now - elapsed;
      elapsed = now - origin;
      frames = CURSORS.map((c) => frameAt(c, elapsed, false));
      raf = requestAnimationFrame(tick);
    };

    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(raf);
      origin = 0;

      if (visible) {
        raf = requestAnimationFrame(tick);
      }
    });

    watcher.observe(root);

    return () => {
      watcher.disconnect();
      cancelAnimationFrame(raf);
    };
  });
</script>

<div class="cursors" bind:this={root} aria-hidden="true">
  {#each CURSORS as cursor, i (cursor.name)}
    {@const frame = frames[i]}
    <div class="cursor" style:left="{frame.x * PERCENT}%" style:top="{frame.y * PERCENT}%">
      {#if frame.click !== null}
        <span class="ripple" style:border-color={cursor.color} style:width="{frame.click * RIPPLE_GROWTH}px" style:height="{frame.click * RIPPLE_GROWTH}px" style:opacity={1 - frame.click}></span>
      {/if}
      <svg viewBox="0 0 16 22" width="16" height="22"><path d="M1 1 L1 17 L5.5 13 L8.5 20 L11 19 L8 12 L14 12 Z" fill={cursor.color} stroke="#000" stroke-width="1.2" stroke-linejoin="round" /></svg>
      <span class="tag" style:background={cursor.color} style:color={cursor.ink}>{cursor.name}</span>
      {#if frame.bubble}
        <span class="bubble">{frame.bubble}</span>
      {/if}
    </div>
  {/each}
</div>

<style>
  .cursors {
    position: absolute;
    inset: 0;
    z-index: 2;
    overflow: hidden;
    pointer-events: none;
  }

  .cursor {
    position: absolute;
    width: 0;
    height: 0;
  }

  svg {
    position: absolute;
    top: 0;
    left: 0;
    filter: drop-shadow(0 2px 4px rgb(0 0 0 / 0.5));
  }

  .tag {
    position: absolute;
    top: 16px;
    left: 12px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 12px;
    line-height: 16px;
    white-space: nowrap;
  }

  .bubble {
    position: absolute;
    top: -26px;
    left: 14px;
    padding: 2px 8px;
    border-radius: 8px;
    background: #fff;
    color: #000;
    font-size: 12px;
    line-height: 16px;
    white-space: nowrap;
  }

  .ripple {
    position: absolute;
    top: 0;
    left: 0;
    border: 2px solid;
    border-radius: 999px;
    transform: translate(-50%, -50%);
  }
</style>
