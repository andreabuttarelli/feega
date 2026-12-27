<script lang="ts">
  import type { Component } from 'svelte';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import MenuRows from './MenuRows.svelte';
  import type { MenuGroup } from './menu-rows';
  import { holdOpen } from './open-panels';
  import { tabDrag } from './work-tabs.svelte';

  let { tab, title, icon: Icon, on, groups }: { tab: string; title: string; icon: Component<{ size?: number }>; on: boolean; groups: MenuGroup[] } = $props();

  const MENU_EDGE = 12;
  const MENU_GAP = 4;

  let head = $state<HTMLElement | null>(null);
  let menuEl = $state<HTMLElement | null>(null);
  let menuW = $state(0);
  let at = $state.raw<{ x: number; y: number } | null>(null);
  let page = $state<string | null>(null);

  const close = () => ((at = null), (page = null));

  $effect(() => {
    if (!at) {
      return;
    }

    return holdOpen({ close, back: () => (page !== null ? ((page = null), true) : false), inside: () => menuEl, ignore: () => [head] });
  });

  function open(event: MouseEvent) {
    if (at) {
      close();
      return;
    }
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    at = { x: box.right, y: box.bottom + MENU_GAP };
  }

  function lift(event: DragEvent) {
    event.dataTransfer?.setData('text/plain', title);
    close();
    tabDrag.id = tab;
  }
</script>

<div class="head" class:on class:open={at !== null} role="group" aria-label={title} draggable="true" data-testid="pane-head" data-tab={tab} bind:this={head} ondragstart={lift} ondragend={() => (tabDrag.id = null)}>
  <span class="ico"><Icon size={14} /></span>
  <span class="name">{title}</span>
  <span class="grip" title="Drag to move it" data-testid="pane-grip"><GripVertical size={14} /></span>
  <button type="button" class="more" aria-label="Menu for {title}" aria-haspopup="menu" aria-expanded={at !== null} data-testid="pane-menu" onclick={open}><Ellipsis size={14} /></button>
</div>
{#if at}
  <div class="fmenu floating" data-testid="pane-rows" bind:this={menuEl} bind:clientWidth={menuW} style="left:{Math.max(MENU_EDGE, at.x - menuW)}px;top:{at.y}px"><MenuRows {groups} onclose={close} bind:page /></div>
{/if}

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    height: 100%;
    padding: 0 4px 0 14px;
    color: var(--ui-text-3);
    font-size: 13px;
    cursor: grab;
    user-select: none;
    -webkit-app-region: no-drag;
  }

  .head.on {
    color: var(--ui-text);
  }

  .ico,
  .grip {
    display: grid;
    flex: none;
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .more {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h28);
    height: var(--sh-h28);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: inherit;
    cursor: pointer;
  }

  .more:hover,
  .open .more {
    background: var(--sh-press);
    color: var(--ui-text);
  }

  .grip,
  .more {
    opacity: 0;
  }

  .head:hover :is(.grip, .more),
  .head.open :is(.grip, .more),
  .more:focus-visible {
    opacity: 1;
  }

  .fmenu.floating {
    position: fixed;
    z-index: 90;
    margin: 0;
    -webkit-app-region: no-drag;
  }
</style>
