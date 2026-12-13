<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
  import { untrack } from 'svelte';
  import { PAGE_SIZE, type Section } from './design-groups';

  type Props = { items: T[]; section: Section; resetKey?: string; children: Snippet<[T[]]> };

  let { items, section, resetKey = '', children }: Props = $props();

  const size = $derived(PAGE_SIZE[section]);
  let shown = $state(untrack(() => PAGE_SIZE[section]));

  const remaining = $derived(Math.max(items.length - shown, 0));

  $effect.pre(() => {
    resetKey;
    shown = untrack(() => size);
  });
</script>

{@render children(items.slice(0, shown))}
{#if remaining > 0}
  <div class="more">
    <button type="button" class="quiet" data-testid="see-more" onclick={() => (shown += size)}>See more ({remaining})</button>
  </div>
{/if}

<style>
  .more {
    display: flex;
    justify-content: center;
    margin-top: 16px;
  }

  .quiet {
    display: inline-flex;
    align-items: center;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .quiet:hover {
    background: var(--ui-input-hover);
  }
</style>
