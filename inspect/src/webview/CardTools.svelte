<script lang="ts">
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import { CARD_COLUMNS_MAX, columnsOfSpan } from '../host/data/card-columns';
  import { holdOpen } from './open-panels';

  type Props = { span: number; ondragstart: (event: DragEvent) => void; ondragend: () => void; onsize: (columns: number) => void; onchange: () => void; onremove: () => void };

  let { span, ondragstart, ondragend, onsize, onchange, onremove }: Props = $props();

  let open = $state(false);
  let menuEl = $state<HTMLElement | null>(null);
  let buttonEl = $state<HTMLElement | null>(null);

  const MENU_WIDTH_PX = 180;
  const EDGE_PX = 8;
  const GAP_PX = 4;

  let at = $state({ top: 0, left: 0 });

  const columns = $derived(columnsOfSpan(span));

  function toggle() {
    if (!open && buttonEl) {
      const box = buttonEl.getBoundingClientRect();
      at = { top: box.bottom + GAP_PX, left: Math.max(EDGE_PX, box.right - MENU_WIDTH_PX) };
    }
    open = !open;
  }

  $effect(() => {
    if (!open) {
      return;
    }

    return holdOpen({ close: () => (open = false), inside: () => menuEl, ignore: () => [buttonEl] });
  });

  const choose = (run: () => void) => () => ((open = false), run());
</script>

<div class="tools" class:open data-testid="card-tools">
  <span class="grip" role="button" tabindex="-1" draggable="true" aria-label="Drag to move this card" title="Drag to move" data-testid="card-grip" {ondragstart} {ondragend}><GripVertical size={14} /></span>
  <button type="button" class="more" aria-label="Card options" aria-expanded={open} title="More" data-testid="card-more" bind:this={buttonEl} onclick={toggle}><Ellipsis size={14} /></button>
  {#if open}
    <div class="fmenu menu" role="menu" data-testid="card-menu" bind:this={menuEl} style:top="{at.top}px" style:left="{at.left}px">
      <button type="button" class="fm-row" role="menuitem" disabled={columns >= CARD_COLUMNS_MAX} data-testid="card-wider" onclick={choose(() => onsize(columns + 1))}>Wider</button>
      <button type="button" class="fm-row" role="menuitem" disabled={columns <= 1} data-testid="card-narrower" onclick={choose(() => onsize(columns - 1))}>Narrower</button>
      <button type="button" class="fm-row" role="menuitem" data-testid="card-change" onclick={choose(onchange)}>Change this</button>
      <button type="button" class="fm-row" role="menuitem" data-testid="card-remove" onclick={choose(onremove)}>Delete</button>
    </div>
  {/if}
</div>

<style>
  .tools {
    position: absolute;
    top: 6px;
    right: 6px;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border-radius: var(--sh-r-row, 8px);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider);
    opacity: 0;
    transition: opacity var(--ui-dur-fast, 120ms);
  }

  :global(section:hover) > .tools,
  :global(section:focus-within) > .tools,
  .tools.open {
    opacity: 1;
  }

  .grip,
  .more {
    display: grid;
    place-items: center;
    min-width: var(--sh-h28, 28px);
    height: var(--sh-h28, 28px);
    padding: 0;
    border: 0;
    border-radius: var(--sh-r-row, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .grip {
    cursor: grab;
  }

  .grip:hover,
  .more:hover {
    background: var(--sh-hover, #262626);
    color: var(--ui-text);
  }

  .menu {
    position: fixed;
    z-index: 30;
    width: 180px;
  }

  .fm-row:disabled {
    opacity: 0.4;
    cursor: default;
  }

  @media (pointer: coarse) {
    .tools {
      opacity: 1;
    }
  }
</style>
