<script lang="ts">
  import { beside } from './beside';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Check from '@lucide/svelte/icons/check';
  import { Select } from 'bits-ui';

  type Props = { badge: string; theme?: string | null; items: { id: string; label: string }[]; choice: string; onchoose: (id: string) => void; bare?: boolean };

  let { badge, theme = null, items, choice, onchoose, bare = false }: Props = $props();
</script>

<div class="reach-row" class:bare data-row="breakpoint">
  <Select.Root type="single" value={choice} onValueChange={(v) => v && onchoose(v)} items={items.map((i) => ({ value: i.id, label: i.label }))}>
    <Select.Trigger class="select reach" aria-label="Breakpoint" data-field="breakpoint" data-choice={choice}>
      <span class="badge" data-testid="breakpoint-badge">{badge}</span>
      <span class="caret"><ChevronDown size={12} /></span>
    </Select.Trigger>
    <Select.Portal>
      <Select.Content class="dropdown-menu" {...beside("bottom")} sideOffset={4}>
        {#each items as item (item.id)}
          <Select.Item class="dropdown-item" value={item.id} label={item.label} data-breakpoint-item={item.id}>
            {#snippet children({ selected })}<span class="check">{#if selected}<Check size={12} />{/if}</span>{item.label}{/snippet}
          </Select.Item>
        {/each}
      </Select.Content>
    </Select.Portal>
  </Select.Root>
  {#if theme}<span class="badge" data-testid="theme-badge">{theme}</span>{/if}
</div>

<style>
  .reach-row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .reach-row :global(.select) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    height: 29px;
    padding: 0 8px 0 9px;
    border: 1px solid var(--ui-field-border);
    border-radius: 7px;
    background: var(--ui-input);
    box-shadow: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
    transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
  }

  .reach-row :global(.select:hover) {
    border-color: var(--ui-field-border-hover);
    background: color-mix(in srgb, var(--ui-text) 3%, var(--ui-input));
  }

  .reach-row :global(.select:focus-visible) {
    border-color: var(--ui-accent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-accent) 22%, transparent);
    outline: none;
  }

  .reach-row.bare {
    flex: none;
    padding: 0;
    border-bottom: 0;
  }

  .reach-row.bare :global(.select) {
    height: 29px;
    padding: 0 8px 0 9px;
    font-size: 11.5px;
  }

  .badge {
    color: var(--ui-accent);
    font-weight: 600;
  }
</style>
