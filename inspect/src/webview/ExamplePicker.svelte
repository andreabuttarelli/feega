<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { PageExample } from './pages';

  type Props = { examples: PageExample[]; onpick: (path: string) => void };

  let { examples, onpick }: Props = $props();
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class="example-picker" title="Pick the value shown for this route" aria-label="Pick the value shown for this route" data-testid="example-picker">
    <span class="value">{examples[0]?.path}</span><ChevronDown size="1em" />
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content class="dropdown-menu example-menu" sideOffset={4} align="start">
      {#each examples as example, i (example.path)}
        <DropdownMenu.Item class="dropdown-item" onSelect={() => onpick(example.path)} data-testid="example-item" data-path={example.path}>
          <span class="check">{#if i === 0}<Check size={12} />{/if}</span>{example.label}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>

<style>
  :global(.example-picker) {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
    min-width: 5em;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    cursor: pointer;
  }

  :global(.example-picker:hover) {
    color: var(--ui-text);
  }

  .value {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  :global(.example-menu) {
    max-height: 320px;
    overflow-y: auto;
  }

  .check {
    display: inline-grid;
    width: 14px;
  }
</style>
