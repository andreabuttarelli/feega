<script lang="ts">
  import type { Snippet } from 'svelte';
  import { PANEL_DEFAULT_PX, clampPanel, saveWidth, savedWidth } from './controls-bar';

  let { children }: { children: Snippet } = $props();

  const STEP_PX = 16;
  const STEPS: Record<string, number> = { ArrowLeft: STEP_PX, ArrowRight: -STEP_PX };

  let width = $state(savedWidth());
  let right = 0;
  let dragging = $state(false);

  function grab(event: PointerEvent) {
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    right = handle.parentElement!.getBoundingClientRect().right;
    dragging = true;
  }

  function drag(event: PointerEvent) {
    if (dragging) {
      width = clampPanel(right - event.clientX);
    }
  }

  function release() {
    if (dragging) {
      saveWidth(width);
    }
    dragging = false;
  }

  function resize(px: number) {
    width = clampPanel(px);
    saveWidth(width);
  }

  function nudge(event: KeyboardEvent) {
    const step = STEPS[event.key];
    if (!step) {
      return;
    }
    event.preventDefault();
    resize(width + step);
  }
</script>

<aside class="fields" class:dragging style:width="{width}px" aria-label="fields" data-testid="fields-panel">
  {@render children()}
  <div class="edge" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize fields" aria-valuenow={width} data-testid="fields-edge" onpointerdown={grab} onpointermove={drag} onpointerup={release} onpointercancel={release} ondblclick={() => resize(PANEL_DEFAULT_PX)} onkeydown={nudge}></div>
</aside>

<style>
  .fields {
    display: flex;
    flex-direction: column;
    position: relative;
    flex: none;
    min-height: 0;
    max-width: 100%;
    max-height: 100%;
    margin-left: auto;
    overflow: hidden;
    border-radius: 22px;
    background: var(--ui-panel);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.45);
    pointer-events: auto;
  }

  .edge {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 1;
    width: 6px;
    cursor: col-resize;
    touch-action: none;
  }

  .edge:hover,
  .edge:focus-visible,
  .dragging > .edge {
    background: color-mix(in srgb, var(--ui-accent) 35%, transparent);
  }
</style>
