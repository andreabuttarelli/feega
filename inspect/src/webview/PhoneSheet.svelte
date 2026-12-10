<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Hand from '@lucide/svelte/icons/hand';
  import Link from '@lucide/svelte/icons/link';
  import Maximize from '@lucide/svelte/icons/maximize-2';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Moon from '@lucide/svelte/icons/moon';
  import PenTool from '@lucide/svelte/icons/pen-tool';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import Sun from '@lucide/svelte/icons/sun';
  import SunMoon from '@lucide/svelte/icons/sun-moon';
  import Tablet from '@lucide/svelte/icons/tablet';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import X from '@lucide/svelte/icons/x';
  import type { Component } from 'svelte';
  import { Mode } from '../messages';
  import { Scheme } from './focus';
  import SharePopover, { type SharePopoverProps } from './SharePopover.svelte';
  import { Sheet, sheetAfterDrag } from './phone';
  import { Size, type Fit } from './sizes';

  type Props = {
    route: string;
    mode: Mode;
    size: Size;
    fit: Fit;
    scheme: Scheme | null;
    canBack: boolean;
    canForward: boolean;
    canUndo: boolean;
    canRedo: boolean;
    sharing: SharePopoverProps;
    onclose: () => void;
    ongo: (path: string) => void;
    onback: () => void;
    onforward: () => void;
    onmode: (mode: Mode) => void;
    onundo: () => void;
    onredo: () => void;
    onsize: (size: Size) => void;
    onwidth: (width: number) => void;
    onscheme: (scheme: Scheme) => void;
    onbrowser: () => void;
  };

  let { route, mode, size, fit, scheme, canBack, canForward, canUndo, canRedo, sharing, onclose, ongo, onback, onforward, onmode, onundo, onredo, onsize, onwidth, onscheme, onbrowser }: Props = $props();

  type Segment<T> = { value: T; label: string; icon: Component };

  const DEVICES: Segment<Size>[] = [
    { value: Size.Full, label: 'fit', icon: Maximize },
    { value: Size.Desktop, label: 'desktop', icon: Monitor },
    { value: Size.Tablet, label: 'tablet', icon: Tablet },
    { value: Size.Phone, label: 'phone', icon: Smartphone }
  ];

  const SCHEMES: Segment<Scheme>[] = [
    { value: Scheme.Light, label: 'light', icon: Sun },
    { value: Scheme.Dark, label: 'dark', icon: Moon },
    { value: Scheme.Device, label: 'system', icon: SunMoon }
  ];

  const MODES: Segment<Mode>[] = [
    { value: Mode.Design, label: 'design', icon: PenTool },
    { value: Mode.Navigate, label: 'navigate', icon: Hand }
  ];

  let address = $state('');
  let dragFrom = $state<number | null>(null);

  $effect(() => {
    address = route;
  });

  const grab = (e: PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragFrom = e.clientY;
  };

  const release = (e: PointerEvent) => {
    if (dragFrom === null) {
      return;
    }

    const next = sheetAfterDrag(e.clientY - dragFrom);
    dragFrom = null;

    if (next === Sheet.Closed) {
      onclose();
    }
  };
</script>

{#snippet segmented(name: string, items: Segment<any>[], current: unknown, pick: (value: any) => void)}
  <div class="segments" role="radiogroup" aria-label={name}>
    {#each items as item (item.value)}
      {@const Icon = item.icon}
      <button type="button" role="radio" aria-checked={current === item.value} aria-label={item.label} class:on={current === item.value} onclick={() => pick(item.value)}><Icon size={16} /><span>{item.label}</span></button>
    {/each}
  </div>
{/snippet}

<div class="sheet" data-testid="phone-sheet">
  <div class="head" role="presentation" onpointerdown={grab} onpointerup={release} onpointercancel={() => (dragFrom = null)}>
    <span class="grip"></span>
    <div class="title-row">
      <h2 class="title">view</h2>
      <button type="button" class="close" aria-label="close" data-testid="sheet-close" onpointerdown={(e) => e.stopPropagation()} onclick={onclose}><X size={16} /></button>
    </div>
  </div>

  <div class="body">
    <section>
      <h3>page</h3>
      <div class="group">
        <form class="row" onsubmit={(e) => (e.preventDefault(), ongo(address))}>
          <input class="address" bind:value={address} aria-label="page path" spellcheck="false" autocapitalize="off" autocomplete="off" enterkeyhint="go" />
        </form>
        <div class="row">
          <div class="segments">
            <button type="button" aria-label="back" disabled={!canBack} onclick={onback}><ArrowLeft size={16} /></button>
            <button type="button" aria-label="forward" disabled={!canForward} onclick={onforward}><ArrowRight size={16} /></button>
            <button type="button" aria-label="reload" onclick={() => ongo(route)}><RotateCw size={16} /></button>
          </div>
        </div>
      </div>
    </section>

    <section>
      <h3>device</h3>
      <div class="group">
        <div class="row">{@render segmented('device', DEVICES, size, onsize)}</div>
        <label class="row">
          <span class="label">size</span>
          <span class="dims">
            <input type="number" inputmode="numeric" value={fit.width} aria-label="width" onchange={(e) => onwidth(Number(e.currentTarget.value))} />
            <span class="times">×</span>
            <span class="height">{fit.height}</span>
          </span>
        </label>
      </div>
    </section>

    <section>
      <h3>appearance</h3>
      <div class="group">
        <div class="row">{@render segmented('theme', SCHEMES, scheme, onscheme)}</div>
      </div>
    </section>

    <section>
      <h3>mode</h3>
      <div class="group">
        <div class="row">{@render segmented('mode', MODES, mode, onmode)}</div>
        <div class="row">
          <span class="label">history</span>
          <div class="segments pair">
            <button type="button" aria-label="undo" disabled={!canUndo} onclick={onundo}><Undo2 size={16} /></button>
            <button type="button" aria-label="redo" disabled={!canRedo} onclick={onredo}><Redo2 size={16} /></button>
          </div>
        </div>
      </div>
    </section>

    <section>
      <div class="group">
        <div class="row action review">
          <Link size={18} /><span class="label">share live link</span>
          <SharePopover {...sharing} />
        </div>
        <button type="button" class="row action" onclick={onbrowser}><ExternalLink size={18} /><span class="label">open in browser</span></button>
      </div>
    </section>
  </div>
</div>

<style>
  .sheet {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 41;
    display: flex;
    flex-direction: column;
    max-height: 85dvh;
    border-radius: 14px 14px 0 0;
    background: var(--ui-bg, var(--ui-panel));
    box-shadow: 0 -8px 24px rgb(0 0 0 / 0.22);
    color: var(--ui-text);
    font-size: 15px;
  }

  .head {
    flex: none;
    padding: 8px 16px 4px;
    touch-action: none;
  }

  .grip {
    display: block;
    width: 36px;
    height: 5px;
    margin: 0 auto 4px;
    border-radius: 999px;
    background: var(--ui-divider);
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
  }

  .title {
    flex: 1;
    min-width: 0;
    margin: 0;
    overflow: hidden;
    font-size: 17px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .close {
    display: grid;
    place-items: center;
    flex: none;
    width: 30px;
    height: 30px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    overflow-y: auto;
    padding: 4px 16px calc(16px + env(safe-area-inset-bottom));
    overscroll-behavior: contain;
  }

  h3 {
    margin: 0 0 6px 12px;
    color: var(--ui-text-2);
    font-size: 13px;
    font-weight: 400;
  }

  .group {
    overflow: hidden;
    border-radius: 12px;
    background: color-mix(in srgb, var(--ui-text) 5%, var(--ui-panel));
    box-shadow: 0 0 0 1px var(--ui-divider);
  }

  .row {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 48px;
    margin: 0;
    padding: 6px 12px;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .row + .row {
    border-top: 1px solid var(--ui-divider);
  }

  .label {
    flex: 1;
    min-width: 0;
  }

  .address {
    box-sizing: border-box;
    width: 100%;
    height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    background: var(--ui-input);
    color: inherit;
    font: inherit;
  }

  .segments {
    display: flex;
    flex: 1;
    gap: 2px;
    padding: 2px;
    border-radius: 9px;
    background: var(--ui-input);
  }

  .segments.pair {
    flex: none;
    width: 112px;
  }

  .segments button {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    height: 32px;
    padding: 0 4px;
    border: 0;
    border-radius: 7px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 13px;
  }

  .segments button.on {
    background: color-mix(in srgb, var(--ui-text) 16%, var(--ui-input));
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.18);
    color: var(--ui-text);
  }

  .segments button:disabled {
    opacity: 0.35;
  }

  .dims {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ui-text-2);
  }

  .dims input {
    box-sizing: border-box;
    width: 72px;
    height: 32px;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-align: right;
  }

  .height {
    min-width: 40px;
    text-align: right;
  }

  .action {
    position: relative;
    color: var(--ui-text);
  }

  .action :global(svg) {
    flex: none;
    color: var(--ui-accent, var(--ui-text-2));
  }

  .review :global(.review-trigger) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
  }
</style>
