<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import ToggleLeft from '@lucide/svelte/icons/toggle-left';
  import { PageStateChoice, STATE_CHOICES, labelOf } from './page-states';

  type Props = { active: PageStateChoice; onpick: (state: PageStateChoice) => void };

  let { active, onpick }: Props = $props();

  const forced = $derived(active !== PageStateChoice.Default);
</script>

<DropdownMenu.Sub>
  <DropdownMenu.SubTrigger class="dropdown-item" aria-label={`Page state: ${labelOf(active)}`} data-testid="page-state">
    <ToggleLeft size={14} /><span class="name">Page state</span>{#if forced}<span class="current" data-testid="page-state-current">{labelOf(active)}</span>{/if}<ChevronRight size={12} />
  </DropdownMenu.SubTrigger>
  <DropdownMenu.Portal>
    <DropdownMenu.SubContent class="dropdown-menu state-menu" sideOffset={4}>
      {#each STATE_CHOICES as choice (choice.id)}
        <DropdownMenu.Item class="dropdown-item" onSelect={() => onpick(choice.id)} data-testid="page-state-item" data-state={choice.id}>
          <span class="check">{#if choice.id === active}<Check size={12} />{/if}</span>{choice.label}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.SubContent>
  </DropdownMenu.Portal>
</DropdownMenu.Sub>

<style>
  :global(.state-menu) {
    z-index: 20;
    min-width: 140px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  :global(.state-menu .dropdown-item) {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    cursor: pointer;
    outline: none;
  }

  :global(.state-menu .dropdown-item[data-highlighted]) {
    background: var(--ui-input);
  }

  .name {
    flex: 1;
  }

  .current {
    color: var(--ui-text-3);
  }

  .check {
    display: inline-grid;
    width: 12px;
  }
</style>
