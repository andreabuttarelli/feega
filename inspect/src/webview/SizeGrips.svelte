<svelte:options css="injected" />

<script lang="ts">
  import type { Rect } from '../messages';
  import type { Step } from '@feega/live-edit/theme-scales';
  import { frameBatch } from './frame-batch';
  import { MarkOrder, ON_ELEMENT, inPage, type DrawingPage, type MarkTarget } from './in-page';
  import { Snap } from './snap';
  import { SizeGrip, shownText, sizeGripsOf, sizedBy, startSizeOf, type Sizes } from './size-grips';

  type Props = {
    box: Rect;
    styles: Record<string, string>;
    scale: number;
    steps?: Step[] | null;
    page: DrawingPage | null;
    at: MarkTarget;
    onpreview?: (sizes: Sizes) => void;
    oncommit: (sizes: Sizes) => void;
    onhug: (grip: SizeGrip) => void;
  };

  let { box, styles, scale, steps = null, page, at, onpreview, oncommit, onhug }: Props = $props();

  let active = $state<{ grip: SizeGrip; sizes: Sizes; box: Rect; start: { w: number; h: number } } | null>(null);

  const grips = $derived(sizeGripsOf(styles));
  const label = (side: 'width' | 'height') => {
    const one = active?.sizes[side];
    if (!one || !active) {
      return '';
    }
    const was = side === 'width' ? { start: active.start.w, box: active.box.width, now: box.width } : { start: active.start.h, box: active.box.height, now: box.height };

    return shownText(one, was.start + was.now - was.box);
  };
  const readout = $derived([label('width'), label('height')].filter(Boolean).join(' × '));

  function startDrag(grip: SizeGrip, event: PointerEvent) {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture?.(event.pointerId);
    const dragBox = { ...box };
    const start = startSizeOf(styles, box);
    const origin = { x: event.clientX, y: event.clientY };
    let latest: Sizes = {};
    active = { grip, sizes: latest, box: dragBox, start };
    const previewBatch = frameBatch<Sizes, Sizes>({
      read: () => ({}),
      step: (_current, next) => next,
      commit: (next) => onpreview?.(next),
      schedule: (run) => void requestAnimationFrame(run)
    });

    const move = (e: PointerEvent) => {
      latest = sizedBy(start, grip, { dx: e.clientX - origin.x, dy: e.clientY - origin.y }, scale, steps, e.altKey ? Snap.Off : Snap.On);
      active = { grip, sizes: latest, box: dragBox, start };
      previewBatch(latest);
    };

    const end = () => {
      previewBatch.flush();
      active = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      target.removeEventListener('lostpointercapture', end);
      target.releasePointerCapture?.(event.pointerId);
      const moved = (latest.width && latest.width.px !== start.w) || (latest.height && latest.height.px !== start.h);
      if (moved) {
        oncommit(latest);
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    target.addEventListener('lostpointercapture', end);
  }
</script>

{#if grips.length}
  <div class="size-layer" data-testid="size-grips" style={`left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`} use:inPage={{ page, id: 'size', at, place: ON_ELEMENT, order: MarkOrder.Size }}>
    {#each grips as grip (grip.id)}
      <button
        type="button"
        class="grip"
        class:dragging={active?.grip === grip.id}
        aria-label={`Resize ${grip.id}`}
        data-testid={`size-grip-${grip.id}`}
        style={`left:${grip.at[0]}%;top:${grip.at[1]}%;cursor:${grip.cursor}`}
        onpointerdown={(e) => startDrag(grip.id, e)}
        ondblclick={(e) => (e.stopPropagation(), onhug(grip.id))}
        onclick={(e) => e.stopPropagation()}
      ></button>
    {/each}
    {#if active && readout}
      <span class="readout" data-testid="size-readout">{readout}</span>
    {/if}
  </div>
{/if}

<style>
  .size-layer {
    position: absolute;
    pointer-events: none;
    contain: layout style;
    z-index: 7;
  }

  .grip {
    position: absolute;
    width: calc(10px / var(--zoom, 1));
    height: calc(10px / var(--zoom, 1));
    padding: 0;
    border: calc(1.5px / var(--zoom, 1)) solid var(--ui-accent);
    border-radius: calc(2px / var(--zoom, 1));
    background: #fff;
    transform: translate(-50%, -50%);
    pointer-events: auto;
  }

  .grip.dragging {
    background: var(--ui-accent);
  }

  .readout {
    position: absolute;
    left: 100%;
    top: 100%;
    margin: calc(6px / var(--zoom, 1)) 0 0 calc(6px / var(--zoom, 1));
    padding: 2px 6px;
    border-radius: 5px;
    background: rgb(15 23 42 / 92%);
    color: #fff;
    font: 600 11px/1.3 var(--ui-mono, monospace);
    white-space: nowrap;
    transform: scale(calc(1 / var(--zoom, 1)));
    transform-origin: top left;
  }
</style>
