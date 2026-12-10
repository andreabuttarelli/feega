<script lang="ts">
  import { INTERNAL_PARAM, internalQuery, InternalScope } from '$lib/admin/internal-scope';

  type Range = { preset: string; from: string; to: string };

  let { scope, ready, range, keep = '' }: { scope: InternalScope; ready: boolean; range: Range; keep?: string } = $props();

  const CUSTOM = 'custom';
  const NOT_READY = 'Not available yet: the database update that holds the list is not applied.';

  const CHOICES = [
    [InternalScope.Exclude, 'Excluded'],
    [InternalScope.Include, 'Included']
  ] as const;

  function hrefFor(choice: InternalScope) {
    const params = new URLSearchParams(keep);
    params.delete(INTERNAL_PARAM);
    params.delete('range');
    params.delete('from');
    params.delete('to');
    params.set('range', range.preset);

    if (range.preset === CUSTOM) {
      params.set('from', range.from);
      params.set('to', range.to);
    }

    const extra = internalQuery(choice);

    return `?${params.toString()}${extra ? `&${extra}` : ''}`;
  }
</script>

<div class="internal-toggle" data-testid="internal-toggle">
  <span class="internal-label">Internal and bots</span>
  <nav class="range" aria-label="Internal devices and bots" data-sveltekit-noscroll data-sveltekit-keepfocus>
    {#each CHOICES as [choice, label] (choice)}
      <a href={hrefFor(choice)} aria-current={scope === choice ? 'true' : undefined}>{label}</a>
    {/each}
  </nav>
  {#if !ready}
    <p class="note unavailable">{NOT_READY}</p>
  {/if}
</div>
