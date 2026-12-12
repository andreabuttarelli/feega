<script lang="ts">
  import type { VariantsView } from '../host/page-variants';
  import { activeRow } from './page-variant-menu';

  type Props = { view: VariantsView | null };

  let { view }: Props = $props();

  const active = $derived(activeRow(view));
</script>

{#if active}
  <span class="editing-note" role="status" data-testid="variant-note">Editing {active.name}: a copy, not the real file</span>
  <span class="editing-note sharing" data-testid="variant-sharing">{active.shared ? 'shared' : 'only you'}</span>
{/if}

<style>
  .editing-note {
    flex: none;
    padding: 2px 8px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-orange, var(--ui-accent)) 20%, transparent);
    color: var(--ui-orange, var(--ui-accent));
    font-size: var(--ui-text-xs);
    font-weight: 500;
    white-space: nowrap;
  }
</style>
