<script lang="ts">
  import { STICKINESS_RULE, type StickinessRow } from '$lib/admin/stickiness';

  let { rows }: { rows: StickinessRow[] } = $props();

  const pct = (value: number | null) => (value === null ? '–' : `${value}%`);
</script>

<div class="scroll"><table data-testid="stickiness">
  <thead><tr><th>Active means</th><th>DAU (7-day avg)</th><th>WAU</th><th>MAU</th><th>DAU/MAU</th><th>WAU/MAU</th></tr></thead>
  <tbody>
    {#each rows as row (row.population)}
      <tr><td>{row.label}</td><td>{row.dau}</td><td>{row.wau}</td><td>{row.mau}</td><td class={row.grade ?? ''}>{pct(row.dauMau)}</td><td>{pct(row.wauMau)}</td></tr>
    {/each}
  </tbody>
</table></div>
<p class="note">{STICKINESS_RULE}. Rolling: last 7 and 30 days up to now, internal devices left out.</p>

<style>
  .below { color: var(--danger, #e5484d); }
  .good { color: var(--warning, #f5a524); }
  .great { color: var(--success, #30a46c); }
</style>
