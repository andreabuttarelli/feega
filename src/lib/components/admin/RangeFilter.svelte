<script lang="ts">
  type Range = { preset: string; from: string; to: string };

  let { range, keep = '' }: { range: Range; keep?: string } = $props();

  const kept = $derived([...new URLSearchParams(keep)]);
  const link = (preset: string) => (keep ? `?range=${preset}&${keep}` : `?range=${preset}`);

  const PRESETS = [
    ['7d', '7 days'],
    ['30d', '30 days'],
    ['90d', '90 days']
  ] as const;
</script>

<nav class="range" aria-label="Date range" data-sveltekit-noscroll data-sveltekit-keepfocus data-sveltekit-preload-data="hover">
  {#each PRESETS as [preset, label] (preset)}
    <a href={link(preset)} aria-current={range.preset === preset ? 'true' : undefined}>{label}</a>
  {/each}
  <form method="get" class="custom" data-sveltekit-noscroll data-sveltekit-keepfocus>
    <input type="hidden" name="range" value="custom" />
    {#each kept as [name, value] (name)}
      <input type="hidden" {name} {value} />
    {/each}
    <input type="date" name="from" aria-label="From" value={range.from} required />
    <input type="date" name="to" aria-label="To" value={range.to} required />
    <button type="submit" aria-current={range.preset === 'custom' ? 'true' : undefined}>Apply</button>
  </form>
</nav>
