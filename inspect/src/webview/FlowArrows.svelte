<script lang="ts">
  import { countLabelsOf, navLabelsOf, type Arrow, type Rect } from './flows';

  type Props = { arrows: Arrow[]; active: Arrow | null; ring: Rect | null; quiet?: boolean; onhover: (arrow: Arrow | null) => void; ontoggle: (id: string) => void };

  let { arrows, active, ring, quiet = false, onhover, ontoggle }: Props = $props();
  const labels = $derived([...navLabelsOf(arrows), ...countLabelsOf(arrows)]);
  const CROWDED_ARROWS = 12;
  const CROWDED_ALPHA = 0.28;
  const CALM_ALPHA = 0.55;
  const alpha = $derived(arrows.length > CROWDED_ARROWS ? CROWDED_ALPHA : CALM_ALPHA);
</script>

<svg class="flows" style={`--line-alpha:${alpha}`} class:quiet class:focus={active !== null && !quiet} data-testid="flow-arrows" aria-hidden="true">
  {#each arrows as arrow (arrow.key)}
    <g data-testid="flow-arrow" data-edge={arrow.key} class:nav={arrow.nav !== null} class:tree={arrow.tree} class:active={arrow.key === active?.key}>
      <path class="line" d={arrow.d} />
      <path class="head" d={arrow.head} />
    </g>
  {/each}

  {#if active?.source}
    <rect class="outline" data-testid="flow-source" x={active.source.x} y={active.source.y} width={active.source.w} height={active.source.h} />
  {/if}
  {#if active && ring}
    <rect class="outline target" data-testid="flow-target" x={ring.x} y={ring.y} width={ring.w} height={ring.h} />
  {/if}

  {#each arrows as arrow (arrow.key)}
    <circle class="dot" class:nav={arrow.nav !== null} data-testid="flow-dot" cx={arrow.dot.x} cy={arrow.dot.y} role="presentation" onmouseenter={() => onhover(arrow)} onmouseleave={() => onhover(null)} onclick={() => arrow.nav && ontoggle(arrow.nav.id)} />
  {/each}
  {#each labels as label (`${label.x},${label.y}`)}
    <text class="count" data-testid="flow-nav" x={label.x} y={label.y}>{label.text}</text>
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
    stroke-width: 1.5px;
    stroke-linecap: round;
    stroke-opacity: var(--line-alpha);
    vector-effect: non-scaling-stroke;
  }

  .quiet g:not(.active):not(.tree) {
    opacity: 0.15;
  }

  .focus g:not(.active) {
    opacity: 0.12;
  }

  .nav .line {
    stroke-dasharray: 6 5;
  }

  .active .line {
    stroke-width: 2px;
    stroke-opacity: 1;
  }

  .head {
    fill: var(--ui-accent);
    fill-opacity: 0.75;
  }

  .active .head {
    fill-opacity: 1;
  }

  .dot {
    r: calc(3px / var(--zoom));
    fill: var(--ui-accent);
    stroke: var(--ui-panel);
    stroke-width: 1.5px;
    vector-effect: non-scaling-stroke;
    pointer-events: all;
    cursor: default;
  }

  .dot.nav {
    cursor: pointer;
  }

  .dot:hover {
    r: calc(5px / var(--zoom));
  }

  .count {
    transform: translate(0, calc(-16px / var(--zoom)));
    fill: var(--ui-accent-text, var(--ui-accent));
    font-size: calc(11px / var(--zoom));
    paint-order: stroke;
    stroke: var(--ui-backdrop);
    stroke-width: calc(2px / var(--zoom));
    stroke-linejoin: round;
    vector-effect: none;
  }

  .outline {
    rx: calc(3px / var(--zoom));
    fill: color-mix(in srgb, var(--ui-accent) 12%, transparent);
    stroke: var(--ui-accent);
    stroke-width: 1.5px;
    vector-effect: non-scaling-stroke;
  }

  .target {
    fill: none;
  }
</style>
