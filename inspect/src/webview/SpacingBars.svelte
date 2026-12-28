<svelte:options css="injected" />

<script lang="ts">
  import type { Rect } from '../messages';
  import { frameBatch } from './frame-batch';
  import { MarkOrder, ON_ELEMENT, inPage, type DrawingPage, type MarkTarget } from './in-page';
  import type { Step } from '@feega/live-edit/theme-scales';
  import { Snap } from './snap';
  import { dragValueOf, snappedDrag, spacingHandlesOf, type SpacingHandle } from './spacing-bars';

  type Props = {
    box: Rect;
    styles: Record<string, string>;
    elements?: number;
    scale: number;
    steps?: Step[] | null;
    page: DrawingPage | null;
    at: MarkTarget;
    onpreview?: (cssProp: string, value: string) => void;
    oncommit: (cssProp: string, value: string) => void;
  };

  let { box, styles, elements = 0, scale, steps = null, page, at, onpreview, oncommit }: Props = $props();

  let hoveredId = $state<string | null>(null);
  let active = $state<{ id: string; value: number; box: Rect; step: Step | null } | null>(null);
  let settled = $state<{ id: string; cssProp: string; value: number; prevRaw: string | undefined; box: Rect } | null>(null);

  const effective = $derived(
    active ?? (settled && styles[settled.cssProp] === settled.prevRaw ? settled : null)
  );
  const shape = $derived(active?.box ?? box);
  const handles = $derived(spacingHandlesOf({ ...shape, x: 0, y: 0 }, styles, effective, elements));
  const lit = $derived(handles.find((h) => h.id === (active?.id ?? hoveredId)) ?? null);

  function startDrag(handle: SpacingHandle, event: PointerEvent) {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture?.(event.pointerId);
    const origin = handle.axis === 'x' ? event.clientX : event.clientY;
    const startValue = handle.value;
    const dragBox = { ...box };
    settled = null;
    active = { id: handle.id, value: startValue, box: dragBox, step: null };
    const previewBatch = frameBatch<{ cssProp: string; value: number }, { cssProp: string; value: number }>({
      read: () => ({ cssProp: handle.cssProp, value: startValue }),
      step: (_current, next) => next,
      commit: (next) => onpreview?.(next.cssProp, `${next.value}px`),
      schedule: (run) => void requestAnimationFrame(run)
    });
    let latest = startValue;

    const move = (e: PointerEvent) => {
      const current = handle.axis === 'x' ? e.clientX : e.clientY;
      const free = dragValueOf(startValue, current - origin, handle.direction, handle.kind, scale);
      const { px: next, step } = snappedDrag(free, steps, e.altKey ? Snap.Off : Snap.On);
      if (latest === next && active?.step === step) {
        return;
      }
      latest = next;
      active = { id: handle.id, value: next, box: dragBox, step };
      previewBatch({ cssProp: handle.cssProp, value: next });
    };

    const end = () => {
      previewBatch.flush();
      const finalValue = latest;
      active = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      target.removeEventListener('lostpointercapture', end);
      target.releasePointerCapture?.(event.pointerId);
      if (finalValue !== startValue) {
        settled = { id: handle.id, cssProp: handle.cssProp, value: finalValue, prevRaw: styles[handle.cssProp], box: dragBox };
        oncommit(handle.cssProp, `${finalValue}px`);
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    target.addEventListener('lostpointercapture', end);
  }
</script>

<div class="spacing-layer" data-testid="spacing-bars" style={`left:${shape.x}px;top:${shape.y}px;width:${shape.width}px;height:${shape.height}px`} use:inPage={{ page, id: 'spacing', at, place: ON_ELEMENT, order: MarkOrder.Spacing }}>
  {#if lit}
    <div
      class={`area ${lit.kind}`}
      data-testid="spacing-area"
      data-kind={lit.kind}
      data-side={lit.side}
      style={`left:${lit.area.x}px;top:${lit.area.y}px;width:${lit.area.width}px;height:${lit.area.height}px`}
    >
    </div>
  {/if}

  {#if lit}
    <span class="readout" data-testid="spacing-readout" style={`left:${lit.bar.x + lit.bar.width}px;top:${lit.bar.y}px`}>{lit.value}px{#if active?.step}{` · ${active.step.name}`}{/if}</span>
  {/if}

  {#each handles as handle (handle.id)}
    <button
      type="button"
      class={`bar ${handle.kind} ${handle.axis}`}
      class:on={lit?.id === handle.id}
      class:dragging={active?.id === handle.id}
      aria-label={`${handle.cssProp}: ${handle.value}px`}
      data-testid={`spacing-bar-${handle.id}`}
      style={`left:${handle.bar.x}px;top:${handle.bar.y}px;width:${handle.bar.width}px;height:${handle.bar.height}px`}
      onmouseenter={() => (hoveredId = handle.id)}
      onmouseleave={() => hoveredId === handle.id && (hoveredId = null)}
      onpointerdown={(e) => startDrag(handle, e)}
      onclick={(e) => e.stopPropagation()}
    ></button>
  {/each}
</div>

<style>
  .spacing-layer {
    position: absolute;
    pointer-events: none;
    contain: layout style;
    z-index: 6;
  }

  .area {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    border-radius: 2px;
  }

  .area.padding {
    background: rgb(16 185 129 / 22%);
    box-shadow: inset 0 0 0 1px rgb(16 185 129 / 55%);
  }

  .area.margin {
    background: rgb(249 115 22 / 22%);
    box-shadow: inset 0 0 0 1px rgb(249 115 22 / 55%);
  }

  .area.gap {
    background: rgb(139 92 246 / 24%);
    box-shadow: inset 0 0 0 1px rgb(139 92 246 / 60%);
  }

  .readout {
    position: absolute;
    z-index: 1;
    margin-left: calc(8px / var(--zoom, 1));
    padding: 2px 6px;
    border-radius: 5px;
    background: rgb(15 23 42 / 92%);
    color: #fff;
    font: 600 11px/1.3 var(--ui-mono, monospace);
    white-space: nowrap;
    box-shadow: 0 2px 8px rgb(0 0 0 / 35%);
    transform: scale(calc(1 / var(--zoom, 1)));
    transform-origin: top left;
    pointer-events: none;
  }

  .bar {
    position: absolute;
    padding: 0;
    border: 0;
    border-radius: 999px;
    pointer-events: auto;
    opacity: 0.96;
    transition: opacity 100ms ease, transform 100ms ease, box-shadow 100ms ease;
    box-shadow:
      0 0 0 calc(1.5px / var(--zoom, 1)) rgb(255 255 255 / 92%),
      0 2px 6px rgb(0 0 0 / 32%);
  }

  .bar.x {
    cursor: ew-resize;
    min-width: calc(7px / var(--zoom, 1));
    min-height: calc(28px / var(--zoom, 1));
  }

  .bar.y {
    cursor: ns-resize;
    min-height: calc(7px / var(--zoom, 1));
    min-width: calc(28px / var(--zoom, 1));
  }

  .bar.padding {
    background: #10b981;
  }

  .bar.margin {
    background: #f97316;
  }

  .bar.gap {
    background: #3b82f6;
  }

  .bar.on,
  .bar:hover {
    opacity: 1;
    transform: scale(1.22);
    box-shadow:
      0 0 0 calc(2px / var(--zoom, 1)) #fff,
      0 3px 10px rgb(0 0 0 / 42%);
  }

  .bar.dragging {
    transition: none;
  }
</style>
