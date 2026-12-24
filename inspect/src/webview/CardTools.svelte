<script lang="ts">
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import MessageCircle from '@lucide/svelte/icons/message-circle';
  import X from '@lucide/svelte/icons/x';
  import { CARD_COLUMNS_MAX, columnsOfSpan } from '../host/data/card-columns';

  type Props = { span: number; ondragstart: (event: DragEvent) => void; ondragend: () => void; onsize: (columns: number) => void; onchange: () => void; onremove: () => void };

  let { span, ondragstart, ondragend, onsize, onchange, onremove }: Props = $props();

  const COLUMNS = Array.from({ length: CARD_COLUMNS_MAX }, (_, at) => at + 1);
  const now = $derived(columnsOfSpan(span));
</script>

<div class="tools" data-testid="card-tools">
  <span class="grip" role="button" tabindex="-1" draggable="true" aria-label="Drag to move this card" title="Drag to move" data-testid="card-grip" {ondragstart} {ondragend}><GripVertical size={14} /></span>
  <span class="sizes" role="group" aria-label="Width in columns">
    {#each COLUMNS as columns (columns)}
      <button type="button" class:on={columns === now} aria-label={`${columns} of ${CARD_COLUMNS_MAX} columns`} aria-pressed={columns === now} title={`${columns} of ${CARD_COLUMNS_MAX} wide`} data-testid="card-size" onclick={() => onsize(columns)}>{columns}</button>
    {/each}
  </span>
  <button type="button" class="icon" aria-label="Change this" title="Change this" data-testid="card-change" onclick={onchange}><MessageCircle size={14} /></button>
  <button type="button" class="icon" aria-label="Delete this card" title="Delete" data-testid="card-remove" onclick={onremove}><X size={14} /></button>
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
    border-radius: var(--ui-radius-lg, 10px);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider);
    opacity: 0;
    transition: opacity var(--ui-dur-fast, 120ms);
  }

  :global(section:hover) > .tools,
  :global(section:focus-within) > .tools,
  .tools:focus-within {
    opacity: 1;
  }

  .grip,
  button {
    display: grid;
    place-items: center;
    min-width: 24px;
    height: 24px;
    padding: 0 4px;
    border: 0;
    border-radius: var(--ui-radius-md, 6px);
    background: none;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm, 12px);
    cursor: pointer;
  }

  .grip {
    cursor: grab;
  }

  .grip:hover,
  button:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .sizes {
    display: flex;
  }

  .sizes button.on {
    background: var(--sh-warm, #ff5100);
    color: #fff;
  }

  @media (pointer: coarse) {
    .tools {
      opacity: 1;
    }
  }
</style>
