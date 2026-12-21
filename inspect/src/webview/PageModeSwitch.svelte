<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy';
  import Square from '@lucide/svelte/icons/square';
  import type { Component } from 'svelte';
  import DeviceBar from './DeviceBar.svelte';
  import { Immersion, stageOf, type Stage } from './device-stage';
  import { BAR_CLEAR_PX, PAGE_MODES, PageMode } from './page-mode';
  import type { Size } from './sizes';

  type Props = { mode: PageMode; device: Size; custom: number | null; area: Stage; onmode: (mode: PageMode) => void; ondevice: (device: Size) => void; onwidth: (width: number) => void };

  let { mode, device, custom, area, onmode, ondevice, onwidth }: Props = $props();

  const ICONS: Record<PageMode, Component> = {
    [PageMode.Canvas]: Copy,
    [PageMode.Single]: Square
  };

  const fit = $derived(stageOf(device, custom, { w: area.w, h: Math.max(area.h - BAR_CLEAR_PX, 0) }, Immersion.Off).fit);
</script>

<div class="modes" data-testid="page-mode">
  <div class="seg" role="group" aria-label="View">
    {#each Object.values(PageMode) as one (one)}
      {@const Icon = ICONS[one]}
      <button type="button" class:on={mode === one} title={PAGE_MODES[one].label} aria-label={PAGE_MODES[one].label} aria-pressed={mode === one} data-testid={`page-mode-${one}`} onclick={() => onmode(one)}><Icon size={14} /></button>
    {/each}
  </div>
  {#if mode === PageMode.Single}<DeviceBar size={device} {fit} onsize={ondevice} {onwidth} />{/if}
</div>

<style>
  .modes {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .seg {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    height: var(--topbar-control-h);
    padding: var(--topbar-seg-pad);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .seg button {
    display: grid;
    place-items: center;
    width: 24px;
    height: calc(var(--topbar-control-h) - 2 * var(--topbar-seg-pad));
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-xs);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .seg button:focus {
    outline: none;
  }

  .seg button:focus-visible {
    outline: 1px solid var(--ui-accent);
    outline-offset: -1px;
  }

  .seg button:hover {
    color: var(--ui-text);
  }

  .seg button.on {
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, transparent),
      0 1px 3px color-mix(in srgb, #000 12%, transparent);
    color: var(--ui-text);
  }
</style>
