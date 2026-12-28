<script lang="ts">
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import X from '@lucide/svelte/icons/x';
  import ZoomIn from '@lucide/svelte/icons/zoom-in';
  import ZoomOut from '@lucide/svelte/icons/zoom-out';
  import Dialog from './Dialog.svelte';
  import { DialogSize } from './dialog';
  import { fitted, panned, zoomed, type View } from './diagram-view';

  type Props = { svg: string; onclose: () => void; onclick: (event: MouseEvent) => void };

  let { svg, onclose, onclick }: Props = $props();

  let view = $state<View>({ x: 0, y: 0, scale: 1 });
  let stage = $state<HTMLDivElement>();
  let drag: { x: number; y: number } | null = null;

  const STEP = 1.25;

  $effect(() => {
    stage && (view = fitted(stage.getBoundingClientRect(), stage.querySelector('svg')!));
  });

  function wheel(event: WheelEvent) {
    event.preventDefault();
    const box = stage!.getBoundingClientRect();
    view = zoomed(view, event.deltaY < 0 ? STEP : 1 / STEP, { x: event.clientX - box.left, y: event.clientY - box.top });
  }

  function button(factor: number) {
    const box = stage!.getBoundingClientRect();
    view = zoomed(view, factor, { x: box.width / 2, y: box.height / 2 });
  }

  function down(event: PointerEvent) {
    drag = { x: event.clientX, y: event.clientY };
    stage!.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent) {
    if (!drag) {
      return;
    }
    view = panned(view, event.clientX - drag.x, event.clientY - drag.y);
    drag = { x: event.clientX, y: event.clientY };
  }
</script>

<Dialog label="Diagram" testid="diagram-dialog" size={DialogSize.Large} onescape={onclose} {onclose}>
  <div class="head">
    <button type="button" aria-label="Zoom in" data-testid="diagram-zoom-in" onclick={() => button(STEP)}><ZoomIn size={14} /></button>
    <button type="button" aria-label="Zoom out" data-testid="diagram-zoom-out" onclick={() => button(1 / STEP)}><ZoomOut size={14} /></button>
    <button type="button" aria-label="Fit" data-testid="diagram-fit" onclick={() => stage && (view = fitted(stage.getBoundingClientRect(), stage.querySelector('svg')!))}><RotateCcw size={14} /></button>
    <span class="grow"></span>
    <button type="button" aria-label="Close" data-testid="diagram-close" onclick={onclose}><X size={14} /></button>
  </div>
  <div class="stage" bind:this={stage} role="presentation" data-testid="diagram-stage" onwheel={wheel} onpointerdown={down} onpointermove={move} onpointerup={() => (drag = null)} {onclick}>
    <div class="paper" style={`transform:translate(${view.x}px,${view.y}px) scale(${view.scale})`}>{@html svg}</div>
  </div>
</Dialog>

<style>
  .head {
    display: flex;
    gap: 2px;
    align-items: center;
    padding: 6px;
  }

  .grow {
    flex: 1;
  }

  .head button {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .head button:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    cursor: grab;
    touch-action: none;
  }

  .paper {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
  }

  .paper :global(svg) {
    display: block;
    max-width: none !important;
  }
</style>
