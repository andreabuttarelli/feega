<script lang="ts">
  import Globe from '@lucide/svelte/icons/globe';

  type Props = { name: string; onopen?: () => void };

  let { name, onopen }: Props = $props();
</script>

{#if onopen}
  <button type="button" class="badge" title="Open translations" data-testid="translation-badge" onpointerdown={(e) => e.stopPropagation()} onclick={(e) => (e.stopPropagation(), onopen())}><Globe size={11} /><span>{name}</span></button>
{:else}
  <span class="badge" data-testid="translation-badge"><Globe size={11} /><span>{name}</span></span>
{/if}

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 240px;
    height: 18px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-panel);
    box-shadow: inset 0 0 0 1px var(--ui-accent);
    color: var(--ui-text);
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
    pointer-events: auto;
  }

  button.badge {
    cursor: pointer;
  }

  button.badge:hover {
    background: color-mix(in srgb, var(--ui-accent) 16%, var(--ui-panel));
  }

  .badge :global(svg) {
    flex: none;
    color: var(--ui-accent);
  }

  span > span,
  .badge > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
