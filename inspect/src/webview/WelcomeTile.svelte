<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import type { Component } from 'svelte';

  type Props = { icon: Component<{ size?: number }>; label: string; detail: string; key: number; on?: boolean; testid: string; onpick: () => void };

  let { icon: Icon, label, detail, key, on = false, testid, onpick }: Props = $props();

  const ICON_PX = 20;
</script>

<button type="button" class="option" class:on aria-pressed={on} data-testid={testid} onclick={onpick}>
  <span class="icon"><Icon size={ICON_PX} /></span>
  <span class="label">{label}</span>
  <span class="detail">{detail}</span>
  {#if on}<span class="tick"><Check size={11} strokeWidth={3} /></span>{:else}<kbd>{key}</kbd>{/if}
</button>

<style>
  .option {
    position: relative;
    display: grid;
    align-content: start;
    gap: 2px;
    min-width: 0;
    padding: 10px 11px;
    border: 0;
    border-radius: var(--sh-r-card, 20px);
    background: var(--sh-card, var(--ui-input));
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 0.15s;
  }

  .option:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }

  .option:hover {
    background: var(--sh-hover, var(--ui-input-hover));
  }

  .option.on {
    background: color-mix(in srgb, var(--ui-accent) 45%, var(--sh-card, var(--ui-input)));
  }

  .option.on .icon,
  .option.on .detail {
    color: var(--ui-text);
  }

  .icon {
    display: block;
    height: 20px;
    margin-bottom: 4px;
    color: var(--ui-text-2);
  }

  .label {
    overflow: hidden;
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .detail {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.4;
  }

  kbd,
  .tick {
    position: absolute;
    top: 7px;
    right: 7px;
    display: grid;
    place-items: center;
    width: 17px;
    height: 17px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-text) 10%, transparent);
    color: var(--ui-text-2);
    font: 500 10px/1 var(--ui-mono, ui-monospace, monospace);
  }

  .tick {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }
</style>
