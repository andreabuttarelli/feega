<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ToggleLeft from '@lucide/svelte/icons/toggle-left';
  import { PageStateChoice, STATE_CHOICES, labelOf } from './page-states';

  type Props = { active: PageStateChoice; onpick: (state: PageStateChoice) => void };

  let { active, onpick }: Props = $props();

  const forced = $derived(active !== PageStateChoice.Default);
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class={forced ? 'state-pill forced' : 'state-pill'} title="Show the page in a state" aria-label={`Page state: ${labelOf(active)}`} data-testid="page-state">
    <ToggleLeft size={14} />{#if forced}<span data-testid="page-state-current">{labelOf(active)}</span><ChevronDown size={12} />{/if}
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content class="dropdown-menu state-menu" sideOffset={4} align="end">
      {#each STATE_CHOICES as choice (choice.id)}
        <DropdownMenu.Item class="dropdown-item" onSelect={() => onpick(choice.id)} data-testid="page-state-item" data-state={choice.id}>
          <span class="check">{#if choice.id === active}<Check size={12} />{/if}</span>{choice.label}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>

<style>
  :global(.state-pill) {
    display: inline-flex;
    align-items: center;
    flex: none;
    gap: 4px;
    height: 22px;
    padding: 0 6px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text-muted, var(--ui-text));
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  :global(.state-pill.forced) {
    border-color: var(--ui-accent);
    color: var(--ui-accent);
  }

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

  .check {
    display: inline-grid;
    width: 12px;
  }
</style>
