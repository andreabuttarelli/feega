<script lang="ts">
  import type { Snippet } from 'svelte';
  import AlignCenterHorizontal from '@lucide/svelte/icons/align-center-horizontal';
  import AlignCenterVertical from '@lucide/svelte/icons/align-center-vertical';
  import AlignEndHorizontal from '@lucide/svelte/icons/align-end-horizontal';
  import AlignEndVertical from '@lucide/svelte/icons/align-end-vertical';
  import AlignHorizontalDistributeCenter from '@lucide/svelte/icons/align-horizontal-distribute-center';
  import AlignStartHorizontal from '@lucide/svelte/icons/align-start-horizontal';
  import AlignStartVertical from '@lucide/svelte/icons/align-start-vertical';
  import AlignVerticalDistributeCenter from '@lucide/svelte/icons/align-vertical-distribute-center';
  import BringToFront from '@lucide/svelte/icons/bring-to-front';
  import SendToBack from '@lucide/svelte/icons/send-to-back';
  import { Align, Axis, Layer } from './board-arrange';
  import { floatAt, type Rect, type Size } from './board-float';

  type Props = { count: number; box: Rect; canvas: Size; named: boolean; shown: boolean; onalign: (to: Align) => void; ondistribute: (axis: Axis) => void; onstack?: (to: Layer) => void; actions?: Snippet };

  let { count, box, canvas, named, shown, onalign, ondistribute, onstack, actions }: Props = $props();

  const FLIP_BELOW_PX = 44;

  let bar = $state<Size>({ w: 0, h: 0 });

  const at = $derived(floatAt({ box, canvas, bar, named }));
  const several = $derived(count > 1);
  const spreadable = $derived(count > 2);
</script>

<div
  class="arrange"
  class:shown
  role="toolbar"
  aria-label="Arrange"
  data-testid="board-arrange"
  data-side={at.side}
  data-flip={at.y < FLIP_BELOW_PX}
  style={`transform:translate3d(${at.x}px,${at.y}px,0)`}
  bind:clientWidth={bar.w}
  bind:clientHeight={bar.h}
>
  {#if several}
    <button type="button" class="tip" aria-label="Align left" data-tip="Align left" data-testid="board-align-left" onclick={() => onalign(Align.Left)}><AlignStartVertical size={15} /></button>
    <button type="button" class="tip" aria-label="Align horizontal centres" data-tip="Align horizontal centres" data-testid="board-align-centre" onclick={() => onalign(Align.Centre)}><AlignCenterVertical size={15} /></button>
    <button type="button" class="tip" aria-label="Align right" data-tip="Align right" data-testid="board-align-right" onclick={() => onalign(Align.Right)}><AlignEndVertical size={15} /></button>
    <button type="button" class="tip" aria-label="Align top" data-tip="Align top" data-testid="board-align-top" onclick={() => onalign(Align.Top)}><AlignStartHorizontal size={15} /></button>
    <button type="button" class="tip" aria-label="Align vertical centres" data-tip="Align vertical centres" data-testid="board-align-middle" onclick={() => onalign(Align.Middle)}><AlignCenterHorizontal size={15} /></button>
    <button type="button" class="tip" aria-label="Align bottom" data-tip="Align bottom" data-testid="board-align-bottom" onclick={() => onalign(Align.Bottom)}><AlignEndHorizontal size={15} /></button>
    {#if spreadable}
      <button type="button" class="tip" aria-label="Distribute horizontally" data-tip="Distribute horizontally" data-testid="board-distribute-h" onclick={() => ondistribute(Axis.Horizontal)}><AlignHorizontalDistributeCenter size={15} /></button>
      <button type="button" class="tip" aria-label="Distribute vertically" data-tip="Distribute vertically" data-testid="board-distribute-v" onclick={() => ondistribute(Axis.Vertical)}><AlignVerticalDistributeCenter size={15} /></button>
    {/if}
    <span class="sep" aria-hidden="true"></span>
  {/if}
  {#if onstack}
    <button type="button" class="tip" aria-label="Bring to front" data-tip="Bring to front (⌘])" data-testid="board-front" onclick={() => onstack(Layer.Front)}><BringToFront size={15} /></button>
    <button type="button" class="tip" aria-label="Send to back" data-tip="Send to back (⌘[)" data-testid="board-back" onclick={() => onstack(Layer.Back)}><SendToBack size={15} /></button>
  {/if}
  {#if actions}
    {#if onstack}<span class="sep" aria-hidden="true"></span>{/if}
    {@render actions()}
  {/if}
</div>

<style>
  .arrange {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent), 0 4px 18px color-mix(in srgb, #000 20%, transparent);
    visibility: hidden;
    pointer-events: none;
    will-change: transform;
  }

  .arrange.shown {
    visibility: visible;
    pointer-events: auto;
  }

  .arrange :global(button) {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 28px;
    min-width: 28px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    white-space: nowrap;
    cursor: pointer;
  }

  .arrange :global(button:hover:not(:disabled)) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .arrange :global(button.on) {
    background: var(--ui-accent);
    color: #fff;
  }

  .arrange :global(button:disabled) {
    opacity: 0.35;
    cursor: default;
  }

  .arrange :global(.sep) {
    width: 1px;
    height: 16px;
    margin: 0 4px;
    background: var(--ui-divider);
  }

  .arrange[data-flip='true'] :global(.tip:hover::after),
  .arrange[data-flip='true'] :global(.tip:focus-visible::after) {
    top: calc(100% + 8px);
    bottom: auto;
  }

  .arrange :global(.tip:hover::after),
  .arrange :global(.tip:focus-visible::after) {
    content: attr(data-tip);
    position: absolute;
    bottom: calc(100% + 8px);
    left: 50%;
    z-index: 6;
    padding: 4px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 12%, transparent), 0 4px 14px color-mix(in srgb, #000 20%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    pointer-events: none;
    transform: translateX(-50%);
  }
</style>
