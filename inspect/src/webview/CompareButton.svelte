<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import WorkingDot from './WorkingDot.svelte';
  import { ai } from './ai-state.svelte';
  import { BarCompare, COMPARE_KEY_LABEL, pairOf, type BarEntry, type CompareTarget } from './compare-entry';
  import { activity, trees } from './worktree-panel.svelte';
  import { isLive } from './worktree-switch';
  import type { TreeRow } from '../messages';

  type Props = { entry: BarEntry; open: boolean; component?: boolean; onopen: (target: CompareTarget) => void; oncomponent?: () => void; onclose: () => void };

  let { entry, open, component = false, onopen, oncomponent, onclose }: Props = $props();

  const here = $derived(trees.view?.trees.find((row) => row.current) ?? null);
  const title = $derived(`Compare (${COMPARE_KEY_LABEL})`);

  const rowsOf = (shown: BarEntry): TreeRow[] => (shown.kind === BarCompare.Menu ? shown.rows : shown.kind === BarCompare.Direct ? [shown.target.base.current ? shown.target.tree : shown.target.base] : []);

  function choose(row: TreeRow) {
    const target = here ? pairOf(here, row) : null;
    target && onopen(target);
  }
</script>

{#if entry.kind === BarCompare.Direct && !component}
  <button type="button" class="bar-compare" class:on={open} aria-pressed={open} {title} aria-label="Compare" data-testid="compare-toggle" onclick={() => (open ? onclose() : onopen(entry.target))}><Columns2 size={13} /></button>
{:else if entry.kind !== BarCompare.Hidden}
  {#if open}
    <button type="button" class="bar-compare on" aria-pressed="true" {title} aria-label="Compare" data-testid="compare-toggle" onclick={onclose}><Columns2 size={13} /></button>
  {:else}
    <DropdownMenu.Root>
      <DropdownMenu.Trigger class="bar-compare" {title} aria-label="Compare" data-testid="compare-toggle"><Columns2 size={13} /></DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content class="dropdown-menu" side="top" sideOffset={8} data-testid="compare-menu">
          {#if component}<DropdownMenu.Item class="dropdown-item" data-testid="compare-component-row" onSelect={() => oncomponent?.()}><span class="name">Compare this component</span></DropdownMenu.Item>{/if}
          {#each rowsOf(entry) as row (row.branch)}
            {@const doing = row.path ? activity.latest[row.path] : undefined}
            <DropdownMenu.Item class="dropdown-item" data-testid="compare-menu-row" data-branch={row.branch} onSelect={() => choose(row)}>
              <span class="name">Compare with {row.branch}</span>
              {#if isLive(row, ai.chats)}<WorkingDot />{/if}
              {#if doing}<span class="step">{doing.what}</span>{/if}
            </DropdownMenu.Item>
          {/each}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  {/if}
{/if}

<style>
  :global(.bar-compare) {
    display: grid;
    place-items: center;
    flex: none;
    width: var(--strip-icon, 28px);
    height: var(--strip-icon, 28px);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  :global(.bar-compare:hover) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  :global(.bar-compare.on) {
    background: color-mix(in srgb, var(--ui-accent) 20%, transparent);
    color: var(--ui-accent);
  }

  .step {
    max-width: 160px;
    overflow: hidden;
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
