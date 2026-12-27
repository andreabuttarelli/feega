<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import type { MenuRow } from './panel-menu';

  let { rows, label = 'More', text = '' }: { rows: MenuRow[]; label?: string; text?: string } = $props();
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class={text ? 'panel-more wide' : 'panel-more'} aria-label={label} data-testid="panel-more">{#if text}{text}{:else}<Ellipsis size={18} />{/if}</DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content class="dropdown-menu fm-menu" side="bottom" sideOffset={8} align="end" aria-label={label}>
      {#each rows as row (row.label)}
        {#if row.sub}
          <DropdownMenu.Sub>
            <DropdownMenu.SubTrigger class="dropdown-item fm-item"><span class="name">{row.label}</span><ChevronRight size={12} /></DropdownMenu.SubTrigger>
            <DropdownMenu.SubContent class="dropdown-menu fm-menu" sideOffset={4}>
              {#each row.sub as inner (inner.label)}
                <DropdownMenu.Item class="dropdown-item fm-item" data-testid={inner.id} onSelect={() => inner.run?.()}>{inner.label}</DropdownMenu.Item>
              {/each}
            </DropdownMenu.SubContent>
          </DropdownMenu.Sub>
        {:else}
          <DropdownMenu.Item class="dropdown-item fm-item" data-testid={row.id} onSelect={() => row.run?.()}>{row.label}</DropdownMenu.Item>
        {/if}
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
