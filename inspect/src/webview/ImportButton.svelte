<script lang="ts">
  import Import from '@lucide/svelte/icons/import';

  type Props = { onimport: () => void };

  let { onimport }: Props = $props();
</script>

<button type="button" class="import" data-testid="import-design" aria-label="Import a design" title="Import a design" onclick={onimport}><Import size={16} /></button>

<style>
  .import {
    display: flex;
    flex: none;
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
    cursor: pointer;
  }

  .import:hover {
    color: var(--ui-text);
  }
</style>
