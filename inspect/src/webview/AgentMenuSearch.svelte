<script lang="ts">
  import { MENU } from './agent-menu';

  let { value = $bindable(), label = MENU.search }: { value: string; label?: string } = $props();
</script>

<input class="search" type="search" placeholder={label} aria-label={label} data-testid="agent-menu-search" bind:value />

<style>
  .search {
    flex: none;
    height: 28px;
    margin: 0 0 4px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .search:focus-visible {
    outline: 1px solid var(--ui-accent);
  }
</style>
