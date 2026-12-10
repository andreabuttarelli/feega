<script lang="ts">
  import { FILTER_FIELDS, type RetentionFilters } from '$lib/admin/retention-filters';

  type Range = { preset: string; from: string; to: string };

  let { range, filters, extended, internal }: { range: Range; filters: RetentionFilters; extended: boolean; internal?: string } = $props();

  const CUSTOM = 'custom';
  const UNAVAILABLE = 'Filters need the database update that is not applied yet. The numbers below use the defaults.';

  const submit = (event: Event) => (event.currentTarget as HTMLSelectElement).form?.requestSubmit();
  const helpOf = (field: (typeof FILTER_FIELDS)[number]) => field.options.find((option) => option.value === filters[field.field])?.help ?? field.help;
</script>

<form method="get" class="filters" data-sveltekit-noscroll data-sveltekit-keepfocus aria-label="Retention filters">
  <input type="hidden" name="range" value={range.preset} />
  {#if range.preset === CUSTOM}
    <input type="hidden" name="from" value={range.from} />
    <input type="hidden" name="to" value={range.to} />
  {/if}

  {#if internal && internal !== 'exclude'}
    <input type="hidden" name="internal" value={internal} />
  {/if}

  {#each FILTER_FIELDS as field (field.field)}
    <label class="filter">
      <span class="filter-label">{field.label}</span>
      <select name={field.field} value={filters[field.field]} disabled={!extended} onchange={submit}>
        {#each field.options as option (option.value)}
          <option value={option.value}>{option.label}</option>
        {/each}
      </select>
      <span class="filter-help">{field.help} {helpOf(field)}</span>
    </label>
  {/each}
</form>

{#if !extended}
  <p class="note unavailable" data-testid="filters-unavailable">{UNAVAILABLE}</p>
{/if}
