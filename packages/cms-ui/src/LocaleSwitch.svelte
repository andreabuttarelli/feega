<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Globe from '@lucide/svelte/icons/globe';
  import { localeLabel } from './locale-label';

  type Props = { locales: string[]; active: string | null; onpick: (locale: string) => void };

  let { locales, active, onpick }: Props = $props();

  let trigger = $state<HTMLElement | null>(null);
  const host = $derived(trigger?.closest<HTMLElement>('.studio') ?? undefined);
</script>

{#if locales.length > 1}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger bind:ref={trigger} class="locale-pill" title="Language of the page" aria-label="Language" data-testid="locale-switch">
      <Globe size={14} /><span data-testid="locale-current">{active ? localeLabel(active) : '--'}</span><ChevronDown size={12} />
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal to={host}>
      <DropdownMenu.Content class="dropdown-menu locale-menu" sideOffset={4} align="end">
        {#each locales as code (code)}
          <DropdownMenu.Item class="dropdown-item" onSelect={() => onpick(code)} data-testid="locale-item" data-locale={code}>
            <span class="code">{localeLabel(code)}</span>
            <span class="check">{#if code === active}<Check size={12} />{/if}</span>
          </DropdownMenu.Item>
        {/each}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
{/if}

<style>
  :global(.locale-pill) {
    display: inline-flex;
    align-items: center;
    flex: none;
    gap: 4px;
    height: var(--topbar-control-h);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  :global(.locale-pill:hover),
  :global(.locale-pill[data-state='open']) {
    color: var(--ui-text);
  }

  :global(.locale-menu) {
    z-index: 20;
    min-width: 96px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  :global(.locale-menu .dropdown-item) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    cursor: pointer;
    outline: none;
  }

  :global(.locale-menu .dropdown-item[data-highlighted]) {
    background: var(--ui-input);
  }

  .check {
    display: inline-grid;
    width: 12px;
    color: var(--ui-text-2);
  }
</style>
