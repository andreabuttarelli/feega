<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';

  type Props = { onblank: () => void; onweb: () => void };

  let { onblank, onweb }: Props = $props();

  let shown = $state(false);

  function pick(action: () => void) {
    shown = false;
    action();
  }
</script>

<svelte:window onclick={() => (shown = false)} />

<div class="cta">
  <button type="button" class="new" data-testid="new-page" aria-haspopup="menu" aria-expanded={shown} aria-label="New page" title="New page" onclick={(e) => (e.stopPropagation(), (shown = !shown))}><Plus size={16} /></button>
  {#if shown}
    <div class="menu" role="menu">
      <button type="button" role="menuitem" data-testid="new-page-blank" onclick={() => pick(onblank)}>Blank / from library</button>
      <button type="button" role="menuitem" data-testid="new-page-web" onclick={() => pick(onweb)}>Web page from URL</button>
    </div>
  {/if}
</div>

<style>
  .cta {
    position: relative;
    flex: none;
  }

  .new {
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
    font-size: var(--ui-text-xs);
    white-space: nowrap;
    cursor: pointer;
  }

  .new:hover {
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

  .menu button:hover {
    background: var(--ui-input);
  }
</style>
