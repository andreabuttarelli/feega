<script lang="ts">
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import MenuRows from './MenuRows.svelte';
  import type { MenuGroup } from './menu-rows';
  import { holdOpen } from './open-panels';

  let { groups }: { groups: MenuGroup[] } = $props();

  let open = $state(false);
  let el = $state<HTMLElement | null>(null);
  let menuEl = $state<HTMLElement | null>(null);

  const close = () => void (open = false);

  $effect(() => (open ? holdOpen({ close, back: () => false, inside: () => menuEl, ignore: () => [el] }) : undefined));
</script>

<div class="rest" bind:this={el}>
  <button type="button" class="more" aria-label="More tabs" title="More tabs" aria-haspopup="menu" aria-expanded={open} data-testid="tab-rest" onclick={() => (open = !open)}><Ellipsis size={16} /></button>
  {#if open}<div class="fmenu list" data-testid="tab-rest-menu" bind:this={menuEl}><MenuRows {groups} onclose={close} onchosen={close} /></div>{/if}
</div>

<style>
  .rest {
    position: relative;
    flex: none;
    -webkit-app-region: no-drag;
  }

  .more {
    display: grid;
    place-items: center;
    width: var(--sh-h32);
    height: var(--sh-h32);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .more:hover,
  .more[aria-expanded='true'] {
    background: var(--sh-card);
    color: var(--ui-text);
  }

  .list {
    position: absolute;
    z-index: 60;
    top: calc(100% + 12px);
    left: 0;
    margin: 0;
  }
</style>
