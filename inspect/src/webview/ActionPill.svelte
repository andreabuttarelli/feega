<script lang="ts">
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import MessageCircle from '@lucide/svelte/icons/message-circle';
  import Play from '@lucide/svelte/icons/play';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';

  type Row = { id: string; label: string; run: () => void };

  type Props = { canUndo: boolean; canRedo: boolean; rows: Row[]; onundo: () => void; onredo: () => void; onpreview: () => void; oncomments: () => void };

  let { canUndo, canRedo, rows, onundo, onredo, onpreview, oncomments }: Props = $props();

  let open = $state(false);

  function pick(row: Row) {
    open = false;
    row.run();
  }

  function outside(event: PointerEvent) {
    const inside = (event.target as HTMLElement).closest('[data-testid=pill-menu], [data-testid=pill-more]');
    !inside && (open = false);
  }
</script>

<svelte:window onpointerdown={outside} onkeydown={(event) => event.key === 'Escape' && (open = false)} />

<div class="pill" data-testid="action-pill">
  <button type="button" class="btn" class:faint={!canUndo} aria-label="undo" title="undo" data-testid="pill-undo" onclick={onundo}><Undo2 size={16} /></button>
  <button type="button" class="btn" class:faint={!canRedo} aria-label="redo" title="redo" data-testid="pill-redo" onclick={onredo}><Redo2 size={16} /></button>
  <button type="button" class="btn" aria-label="preview" title="preview" data-testid="pill-preview" onclick={onpreview}><Play size={16} /></button>
  <button type="button" class="btn" aria-label="comments" title="comments" data-testid="pill-comments" onclick={oncomments}><MessageCircle size={16} /></button>
  <button type="button" class="btn" aria-label="more" aria-expanded={open} title="more" data-testid="pill-more" onclick={() => (open = !open)}><Ellipsis size={16} /></button>
  {#if open}
    <div class="fmenu menu" data-testid="pill-menu">
      <div class="fm-group">
        {#each rows as row (row.id)}
          <button type="button" class="fm-row" data-testid="pill-row-{row.id}" onclick={() => pick(row)}><span class="fm-name">{row.label}</span></button>
        {/each}
      </div>
    </div>
  {/if}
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

  .btn {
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

  .btn:hover {
    background: var(--ui-input-hover);
  }

  .faint {
    opacity: 0.35;
  }

  .menu {
    position: absolute;
    right: 0;
    bottom: calc(100% + 10px);
    margin: 0;
  }
</style>
