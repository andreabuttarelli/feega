<script lang="ts">
  import type { Snippet } from 'svelte';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import Layers from '@lucide/svelte/icons/layers';

  import { LAYERS_DEFAULT_PX, LAYERS_STEP_PX, clampLayers, savedLayersWidth, saveLayersWidth } from './layers-width';

  type Props = { open: boolean; ontoggle: () => void; children: Snippet };

  let { open, ontoggle, children }: Props = $props();

  let width = $state(savedLayersWidth());
  let left = 0;
  let dragging = $state(false);

  const setWidth = (px: number) => (width = clampLayers(px, window.innerWidth));

  function grab(event: PointerEvent) {
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    left = handle.parentElement!.getBoundingClientRect().left;
    dragging = true;
  }

  function drag(event: PointerEvent) {
    dragging && setWidth(event.clientX - left);
  }

  function release() {
    dragging && saveLayersWidth(width);
    dragging = false;
  }

  function reset() {
    width = LAYERS_DEFAULT_PX;
    saveLayersWidth(width);
  }

  function nudge(event: KeyboardEvent) {
    const step = event.key === 'ArrowRight' ? LAYERS_STEP_PX : event.key === 'ArrowLeft' ? -LAYERS_STEP_PX : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    setWidth(width + step);
    saveLayersWidth(width);
  }
</script>

{#if open}
  <aside class="strip" class:dragging style:width="{width}px" aria-label="layers" data-testid="layers-strip">
    <header>
      <Layers size={16} />
      <span>layers</span>
      <button type="button" aria-label="fold the layers" title="fold the layers" data-testid="layers-fold" onclick={ontoggle}><ChevronLeft size={16} /></button>
    </header>
    <div class="body">{@render children()}</div>
    <div class="edge" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize layers" aria-valuenow={width} data-testid="layers-edge" onpointerdown={grab} onpointermove={drag} onpointerup={release} onpointercancel={release} ondblclick={reset} onkeydown={nudge}></div>
  </aside>
{:else}
  <button type="button" class="handle" aria-label="show the layers" title="show the layers" data-testid="layers-unfold" onclick={ontoggle}><Layers size={18} /></button>
{/if}

<style>
  .strip {
    display: flex;
    flex-direction: column;
    position: relative;
    flex: none;
    min-height: 0;
    overflow: hidden;
    border-radius: 22px;
    background: var(--ui-panel);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.45);
    pointer-events: auto;
  }

  .edge {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 1;
    width: 10px;
    cursor: col-resize;
    touch-action: none;
  }

  .edge:hover,
  .edge:focus-visible,
  .dragging > .edge {
    background: color-mix(in srgb, var(--ui-accent) 35%, transparent);
  }

  header {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    height: var(--sh-h48);
    padding: 0 8px 0 16px;
    color: var(--ui-text-2);
    font-size: var(--sh-t14);
  }

  header span {
    flex: 1;
  }

  button {
    display: grid;
    place-items: center;
    border: 0;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  header button {
    width: var(--sh-h32);
    height: var(--sh-h32);
    border-radius: 16px;
    background: none;
  }

  header button:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .body {
    flex: 1;
    min-height: 0;
    padding: 0 6px 10px;
    overflow: auto;
  }

  .handle {
    width: var(--sh-h44);
    height: var(--sh-h44);
    border-radius: 22px;
    background: var(--ui-panel);
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.4);
    pointer-events: auto;
  }

  .handle:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
