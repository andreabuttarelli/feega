<script lang="ts">
  import Blocks from '@lucide/svelte/icons/blocks';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Link from '@lucide/svelte/icons/link';
  import Moon from '@lucide/svelte/icons/moon';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import Sun from '@lucide/svelte/icons/sun';
  import SunMoon from '@lucide/svelte/icons/sun-moon';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import type { Component, Snippet } from 'svelte';
  import { Scheme } from './focus';
  import SharePopover, { type SharePopoverProps } from './SharePopover.svelte';
  import CloudSave from './CloudSave.svelte';
  import { cloudWork } from './cloud-work-state.svelte';
  import PhoneFrame from './PhoneFrame.svelte';
  import { pageNameOf } from './phone';

  type Props = {
    route: string;
    scheme: Scheme | null;
    canBack: boolean;
    canForward: boolean;
    canUndo: boolean;
    canRedo: boolean;
    sharing: SharePopoverProps;
    panel?: Snippet | null;
    places: { id: string; label: string }[];
    publish: Snippet | null;
    account: Snippet;
    onplace: (id: string) => void;
    onconnect: (() => void) | null;
    onclose: () => void;
    ongo: (path: string) => void;
    onback: () => void;
    onforward: () => void;
    onundo: () => void;
    onredo: () => void;
    onscheme: (scheme: Scheme) => void;
    onbrowser: () => void;
  };

  let { route, scheme, canBack, canForward, canUndo, canRedo, sharing, panel = null, places, publish, account, onplace, onconnect, onclose, ongo, onback, onforward, onundo, onredo, onscheme, onbrowser }: Props = $props();

  type Segment<T> = { value: T; label: string; icon: Component };

  const SCHEMES: Segment<Scheme>[] = [
    { value: Scheme.Light, label: 'light', icon: Sun },
    { value: Scheme.Dark, label: 'dark', icon: Moon },
    { value: Scheme.Device, label: 'system', icon: SunMoon }
  ];

  let address = $state('');

  $effect(() => {
    address = route;
  });
</script>

{#snippet segmented(name: string, items: Segment<any>[], current: unknown, pick: (value: any) => void)}
  <div class="segments" role="radiogroup" aria-label={name}>
    {#each items as item (item.value)}
      {@const Icon = item.icon}
      <button type="button" role="radio" aria-checked={current === item.value} aria-label={item.label} class:on={current === item.value} onclick={() => pick(item.value)}><Icon size={16} /><span>{item.label}</span></button>
    {/each}
  </div>
{/snippet}

<PhoneFrame title="more" label="More" testid="phone-sheet" {onclose}>
  <div class="body">
    <section>
      <h3>page</h3>
      <div class="group">
        <div class="row"><b data-testid="more-page-name">{pageNameOf(route)}</b></div>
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

    {#if places.length > 0}
      <section>
        <h3>go to</h3>
        <div class="group">
          {#each places as place (place.id)}
            <button type="button" class="row action" data-testid={`more-place-${place.id}`} onclick={() => onplace(place.id)}><span class="label">{place.label}</span><ChevronRight size={18} /></button>
          {/each}
        </div>
      </section>
    {/if}

    <section>
      <h3>appearance</h3>
      <div class="group">
        <div class="row">{@render segmented('theme', SCHEMES, scheme, onscheme)}</div>
      </div>
    </section>

    {#if cloudWork.work}
      <section>
        <h3>your work</h3>
        <div class="group" data-testid="more-cloud-save"><CloudSave /></div>
      </section>
    {/if}

    <section>
      <h3>history</h3>
      <div class="group">
        <div class="row">
          <span class="label">undo and redo</span>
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
          {#if panel}{@render panel()}{:else}<SharePopover {...sharing} />{/if}
        </div>
        {#if onconnect}<button type="button" class="row action" data-testid="more-connect" onclick={onconnect}><Blocks size={18} /><span class="label">connect apps</span></button>{/if}
        <button type="button" class="row action" onclick={onbrowser}><ExternalLink size={18} /><span class="label">open in browser</span></button>
      </div>
    </section>

    {#if publish}
      <section>
        <h3>publish</h3>
        <div class="tool" data-testid="more-publish">{@render publish()}</div>
      </section>
    {/if}

    <section>
      <h3>settings and account</h3>
      <div class="tool" data-testid="more-account">{@render account()}<span class="label">Feega menu</span></div>
    </section>
  </div>
</PhoneFrame>

<style>
  .body {
    display: flex;
    flex-direction: column;
    gap: 12px;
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
    padding: 2px 12px;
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

  b {
    font-weight: 500;
  }

  .tool :global(.mark) {
    min-width: 44px;
    min-height: 44px;
  }

  .tool :global(.publish) {
    flex: 1;
  }

  .tool :global(.publish-trigger) {
    min-height: 44px;
  }

  .tool :global(.panel) {
    position: static;
    width: auto;
    margin-top: 8px;
  }

  .tool {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    padding-left: 12px;
  }

  .address {
    box-sizing: border-box;
    font-size: 16px;
    width: 100%;
    height: 44px;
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
    height: 44px;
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
