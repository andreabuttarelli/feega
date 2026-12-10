<script lang="ts">
  import type { Tip } from './chart-format';

  type Props = { tip: Tip; left: number; top: number; visible: boolean; width?: number };

  let { tip, left, top, visible, width = $bindable(0) }: Props = $props();

  const spoken = $derived([tip.title, ...tip.rows.map((row) => `${row.label} ${row.value}`)].join(', '));
</script>

<div class="tip" class:shown={visible} style="left: {left}px; top: {top}px" bind:clientWidth={width} aria-hidden="true">
  <p class="tip-title">{tip.title}</p>
  {#each tip.rows as row (row.label)}
    <p class="tip-row">
      <span class="swatch {row.swatch}"></span>
      <span class="tip-label">{row.label}</span>
      <span class="tip-value">{row.value}</span>
    </p>
  {/each}
</div>
<div class="sr-only" aria-live="polite">{visible ? spoken : ''}</div>
