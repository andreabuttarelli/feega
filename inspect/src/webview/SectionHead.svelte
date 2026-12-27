<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { Snippet } from 'svelte';

  type Props = { title: string; open: boolean; ontoggle: () => void; actions?: Snippet };

  let { title, open, ontoggle, actions }: Props = $props();
</script>

<div class="head">
  <button type="button" class="title" aria-expanded={open} onclick={ontoggle}>
    <span class="chevron" class:shut={!open}><ChevronDown size={12} /></span>{title}
  </button>
  {#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
  .head {
    display: flex;
    align-items: center;
    height: 34px;
    padding: 0 10px;
  }

  .title {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 6px 0 2px;
    border: 0;
    border-radius: 6px;
    background: none;
    box-shadow: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    text-align: left;
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .title:hover {
    background: color-mix(in srgb, var(--ui-text) 6%, transparent);
    color: var(--ui-text);
  }

  .chevron {
    display: grid;
    place-items: center;
    width: 16px;
    color: var(--ui-text-3);
    transition: transform 140ms ease, color 120ms ease;
  }

  .title:hover .chevron {
    color: var(--ui-text-2);
  }

  .chevron.shut {
    transform: rotate(-90deg);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 2px;
  }
</style>
