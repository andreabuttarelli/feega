<script lang="ts">
  import type { NodeDetail } from '$lib/admin/funnel';
  import { seriesText } from './chart-format';
  import CountBars from './CountBars.svelte';

  let { detail }: { detail: NodeDetail | undefined } = $props();

  const MS_PER_SECOND = 1000;
  const percent = (value: number | null) => (value === null ? 'n/a' : `${value}%`);
  const median = (ms: number | null) => (ms === null ? 'n/a' : seriesText('duration', Math.round(ms / MS_PER_SECOND)));
</script>

<section class="details" data-testid="funnel-details" aria-live="polite">
  {#if detail}
    <h2>{detail.label}</h2>
    <div class="stat-tiles">
      <div class="stat-tile"><span class="stat-name">Installs</span><span class="stat-value">{detail.count}</span></div>
      <div class="stat-tile"><span class="stat-name">Of previous step</span><span class="stat-value">{percent(detail.ofPrevious)}</span></div>
      <div class="stat-tile"><span class="stat-name">Of all installs</span><span class="stat-value">{percent(detail.ofTotal)}</span></div>
      <div class="stat-tile"><span class="stat-name">Median time from previous step</span><span class="stat-value">{median(detail.medianMs)}</span></div>
    </div>

    <div class="columns">
      <div>
        <CountBars title="Actions taken at this step" rows={detail.actions.map((action) => ({ name: action.event, count: action.count }))} />
        <p class="note">Events between this step and the next, from {detail.count} installs.</p>
      </div>
      <div>
        <CountBars title="Error classes" rows={detail.errors} />
        <p class="note">Installs that sent each class at any point.</p>
      </div>
      <div><CountBars title="Surface" rows={detail.surfaces} /></div>
      <div><CountBars title="OS" rows={detail.systems} /></div>
      <div><CountBars title="Framework" rows={detail.frameworks} /></div>
    </div>
  {:else}
    <p class="empty">Select a step in the flow to see who is there, what they did and where the errors come from.</p>
  {/if}
</section>

<style>
  .columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: 8px 28px;
  }
</style>
