<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import Type from '@lucide/svelte/icons/type';
  import Heading from '@lucide/svelte/icons/heading';
  import RectangleHorizontal from '@lucide/svelte/icons/rectangle-horizontal';
  import Link from '@lucide/svelte/icons/link';
  import ImageIcon from '@lucide/svelte/icons/image';
  import Square from '@lucide/svelte/icons/square-dashed';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import { AddKind } from '@feega/live-edit/add-node';

  import type { Component } from 'svelte';
  import { ADD_DRAG_TYPE } from './insert-drop';
  import { ADD_ITEMS } from './structure-menu';

  type Props = { disabled: boolean; onadd: (kind: AddKind) => void; onlibrary: () => void };

  let { disabled, onadd, onlibrary }: Props = $props();

  const ICONS: Record<string, Component> = {
    [AddKind.Text]: Type,
    [AddKind.Heading]: Heading,
    [AddKind.Button]: RectangleHorizontal,
    [AddKind.Link]: Link,
    [AddKind.Image]: ImageIcon,
    [AddKind.Container]: Square
  };

  let shown = $state(false);

  function pick(action: () => void) {
    shown = false;
    action();
  }
</script>

<svelte:window onclick={() => (shown = false)} />

<div class="head">
  <h3 class="title">Layers</h3>
  <div class="cta">
    <button type="button" class="plus" data-testid="layers-add" aria-haspopup="menu" aria-expanded={shown} aria-label="Add layer" title="Add layer" onclick={(e) => (e.stopPropagation(), (shown = !shown))}><Plus size={16} /></button>
    {#if shown}
      <div class="menu" role="menu" data-testid="layers-add-menu">
        {#each ADD_ITEMS as item (item.id)}
          {@const Icon = ICONS[item.id]}
          <button type="button" role="menuitem" data-testid={`add-kind-${item.id}`} {disabled} draggable={!disabled} ondragstart={(e) => e.dataTransfer?.setData(ADD_DRAG_TYPE, item.id)} onclick={() => pick(() => onadd(item.id as AddKind))}>{#if Icon}<Icon size={14} />{/if}<span>{item.label}</span></button>
        {/each}
        <hr />
        <button type="button" role="menuitem" data-testid="library-button" onclick={() => pick(onlibrary)}><LayoutGrid size={14} /><span>Library</span></button>
      </div>
    {/if}
  </div>
</div>

<style>
  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 12px 8px 4px 12px;
  }

  .title {
    flex: 1;
    margin: 0;
    color: var(--ui-text);
    font-size: var(--ui-text-md);
    font-weight: 500;
  }

  .cta {
    position: relative;
    flex: none;
  }

  .plus {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  .plus:hover {
    color: var(--ui-text);
  }

  .menu {
    position: absolute;
    top: 32px;
    right: 0;
    z-index: 20;
    display: flex;
    flex-direction: column;
    min-width: 160px;
    padding: 4px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel, var(--ui-input));
    box-shadow: 0 6px 20px rgb(0 0 0 / 0.3);
  }

  .menu button {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-align: left;
    cursor: pointer;
  }

  .menu button:hover:not(:disabled) {
    background: var(--ui-input);
  }

  .menu button:disabled {
    opacity: 0.4;
    cursor: default;
  }

  hr {
    width: 100%;
    height: 0;
    margin: 4px 0;
    border: 0;
    border-top: 1px solid var(--ui-divider);
  }
</style>
