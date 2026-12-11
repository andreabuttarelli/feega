<script lang="ts">
  import type { Arrow } from './flows';

  let { arrows }: { arrows: Arrow[] } = $props();
</script>

<svg class="flows" data-testid="flow-arrows" aria-hidden="true">
  {#each arrows as arrow (arrow.key)}
    <g data-testid="flow-arrow" data-edge={arrow.key}>
      <path class="line" d={arrow.d} />
      <path class="head" d={arrow.head} />
    </g>
  {/each}
</svg>

<style>
  .flows {
    position: absolute;
    top: 0;
    left: 0;
    width: 1px;
    height: 1px;
    overflow: visible;
    pointer-events: none;
  }

  .line {
    fill: none;
    stroke: var(--ui-accent);
    stroke-width: 2.5px;
    vector-effect: non-scaling-stroke;
  }

  .head {
    fill: var(--ui-accent);
  }
</style>
