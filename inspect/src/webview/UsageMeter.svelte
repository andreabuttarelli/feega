<script lang="ts">
  import { percentText, type Meter } from './usage-view';

  type Props = { meter: Meter; detail?: string };

  let { meter, detail = '' }: Props = $props();
</script>

<div class="usage-meter" data-tone={meter.tone}>
  <div class="line">
    <span>{meter.label}</span>
    <span class="value">{percentText(meter.percent)} used</span>
  </div>
  <div class="track" role="progressbar" aria-label={meter.label} aria-valuemin="0" aria-valuemax="100" aria-valuenow={meter.percent}><i style:width="{meter.percent}%"></i></div>
  {#if detail}<span class="detail">{detail}</span>{/if}
</div>

<style>
  .usage-meter { display: grid; gap: 4px; font-size: 13px; }
  .line { display: flex; justify-content: space-between; gap: 8px; }
  .detail { color: var(--ui-text-3); font-size: 12px; }
  .value { flex: none; font-variant-numeric: tabular-nums; }
  .track { height: 4px; border-radius: 2px; background: #333; overflow: hidden; }
  i { display: block; height: 100%; border-radius: 2px; background: var(--ui-accent); }
  [data-tone='warn'] i { background: #f0a83a; }
  [data-tone='warn'] .value { color: #f0a83a; }
  [data-tone='out'] i { background: var(--ui-red, #ff453a); }
  [data-tone='out'] .value { color: var(--ui-red, #ff453a); }
</style>
