<script lang="ts">
  type Row = { country: string; installs: number; share: number };

  let { rows }: { rows: Row[] } = $props();

  const UNKNOWN = 'Unknown';
  const regions = new Intl.DisplayNames(['en'], { type: 'region' });

  function countryName(code: string) {
    if (code === UNKNOWN) {
      return UNKNOWN;
    }

    try {
      return regions.of(code) ?? code;
    } catch {
      return code;
    }
  }

  const detail = (row: Row) => `${countryName(row.country)}: ${row.installs.toLocaleString('en')} installs, ${row.share}% of the total`;
</script>

{#if rows.length}
  <ul class="bars">
    {#each rows as row (row.country)}
      <li title={detail(row)} aria-label={detail(row)}>
        <span class="name">{countryName(row.country)}</span>
        <span class="track"><span class="fill" style="width: {row.share}%"></span></span>
        <span class="count">{row.installs}</span>
        <span class="share">{row.share}%</span>
      </li>
    {/each}
  </ul>
{:else}
  <p class="empty">No activity in this range.</p>
{/if}
