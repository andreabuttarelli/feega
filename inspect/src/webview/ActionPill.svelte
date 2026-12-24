<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import MessageCircle from '@lucide/svelte/icons/message-circle';
  import Play from '@lucide/svelte/icons/play';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';

  type Row = { id: string; label: string; run: () => void };

  type Props = { canUndo: boolean; canRedo: boolean; note: string | null; rows: Row[]; onundo: () => void; onredo: () => void; onpreview: () => void; oncomments: () => void };

  let { canUndo, canRedo, note, rows, onundo, onredo, onpreview, oncomments }: Props = $props();
</script>

<div class="pill" data-testid="action-pill">
  {#if note}<span class="note" data-testid="pill-note">{note}</span>{/if}
  <button type="button" class="btn" class:faint={!canUndo} aria-label="undo" title="undo" data-testid="pill-undo" onclick={onundo}><Undo2 size={16} /></button>
  <button type="button" class="btn" class:faint={!canRedo} aria-label="redo" title="redo" data-testid="pill-redo" onclick={onredo}><Redo2 size={16} /></button>
  <button type="button" class="btn" aria-label="preview" title="preview" data-testid="pill-preview" onclick={onpreview}><Play size={16} /></button>
  <button type="button" class="btn" aria-label="comments" title="comments" data-testid="pill-comments" onclick={oncomments}><MessageCircle size={16} /></button>
  <DropdownMenu.Root>
    <DropdownMenu.Trigger class="btn" aria-label="more" title="more" data-testid="pill-more"><Ellipsis size={16} /></DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content class="dropdown-menu fm-menu" side="top" sideOffset={10} align="end" data-testid="pill-menu">
        {#each rows as row (row.id)}
          <DropdownMenu.Item class="dropdown-item fm-item" data-testid="pill-row-{row.id}" onSelect={row.run}>{row.label}</DropdownMenu.Item>
        {/each}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
</div>

<style>
  .pill {
    position: absolute;
    bottom: 18px;
    left: 50%;
    z-index: 100;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px;
    transform: translateX(-50%);
    border-radius: 22px;
    background: #0a0a0a;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.45);
  }

  .btn,
  .pill :global(.btn) {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: 0;
    border-radius: 17px;
    background: transparent;
    color: var(--ui-text);
    cursor: pointer;
  }

  .btn:hover,
  .pill :global(.btn:hover) {
    background: var(--ui-input-hover);
  }

  .faint {
    opacity: 0.35;
  }

  .note {
    padding: 0 10px 0 12px;
    color: var(--ui-orange);
    max-width: 260px;
    overflow: hidden;
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
