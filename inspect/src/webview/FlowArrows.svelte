<script lang="ts">
  import { countLabelsOf, ArrowMark, headPath, navLabelsOf, scrollMarkPath, sourcesOf, type Arrow, type Rect } from './flows';

  type Props = { lit?: Record<string, string[]>; arrows: Arrow[]; scale: number; active: Arrow | null; ring: Rect | null; quiet?: boolean; rings?: Rect[]; onhover: (arrow: Arrow | null) => void; ontoggle: (id: string) => void };

  let { lit = {}, arrows, scale, active, ring, quiet = false, rings = [], onhover, ontoggle }: Props = $props();
  const navLabels = $derived(navLabelsOf(arrows));
  const countLabels = $derived(countLabelsOf(arrows));
  const byKey = (key: string | undefined) => arrows.find((arrow) => arrow.key === key) ?? null;
  const MAX_LISTED = 8;
  const listed = $derived(active ? active.links.slice(0, active.links.length > MAX_LISTED + 1 ? MAX_LISTED : active.links.length) : []);
  const hidden = $derived(active ? active.links.length - listed.length : 0);
  const sources = $derived(active ? sourcesOf(active) : []);
  const CROWDED_ARROWS = 12;
  const CROWDED_ALPHA = 0.5;
  const CALM_ALPHA = 0.8;
  const alpha = $derived(arrows.length > CROWDED_ARROWS ? CROWDED_ALPHA : CALM_ALPHA);
</script>

<svg class="flows" style={`--line-alpha:${alpha}`} class:quiet class:focus={active !== null && !quiet} data-testid="flow-arrows" aria-hidden="true">
  {#each arrows as arrow (arrow.key)}
    <g data-testid="flow-arrow" data-edge={arrow.key} class:nav={arrow.nav !== null} class:tree={arrow.tree} class:cross={arrow.cross} class:active={arrow.key === active?.key} class:lit={lit[arrow.key] !== undefined} style={lit[arrow.key] ? `--lit:${lit[arrow.key].at(-1)}` : undefined}>
      {#if arrow.anchored && arrow.source}
        <rect class="ring" data-testid="flow-ring" x={arrow.source.x} y={arrow.source.y} width={arrow.source.w} height={arrow.source.h} />
      {/if}
      {#if arrow.mark === ArrowMark.Scroll}
        <path class="scroll-mark" data-testid="flow-scroll-mark" d={scrollMarkPath(arrow.from, scale)} />
      {/if}
      <path class="line" d={arrow.d} />
      <path class="head" d={headPath(arrow, scale)} />
      <path class="hit" data-testid="flow-hit" d={arrow.d} role="presentation" onmouseenter={() => onhover(arrow)} onmouseleave={() => onhover(null)} />
    </g>
  {/each}

  {#each rings as box (`${box.x},${box.y}`)}
    <rect class="ring" data-testid="flow-ring" x={box.x} y={box.y} width={box.w} height={box.h} />
    <circle class="dot anchored" data-testid="flow-dot" cx={box.x + box.w} cy={box.y + box.h / 2} />
  {/each}

  {#each sources as box (`${box.x},${box.y}`)}
    <rect class="outline" data-testid="flow-source" x={box.x} y={box.y} width={box.w} height={box.h} />
  {/each}
  {#if active && ring}
    <rect class="outline target" data-testid="flow-target" x={ring.x} y={ring.y} width={ring.w} height={ring.h} />
  {/if}

  {#each arrows as arrow (arrow.key)}
    <circle class="dot" class:anchored={arrow.anchored === true} class:nav={arrow.nav !== null} data-testid="flow-dot" cx={arrow.dot.x} cy={arrow.dot.y} role="presentation" onmouseenter={() => onhover(arrow)} onmouseleave={() => onhover(null)} onclick={() => arrow.nav && ontoggle(arrow.nav.id)} />
  {/each}
  {#each navLabels as label (`${label.x},${label.y}`)}
    <text class="count" data-testid="flow-nav" x={label.x} y={label.y}>{label.text}</text>
  {/each}
  {#each countLabels as label (label.key)}
    <text class="count hot" data-testid="flow-count" x={label.x} y={label.y} role="presentation" onmouseenter={() => onhover(byKey(label.key))} onmouseleave={() => onhover(null)}>{label.text}</text>
  {/each}
  {#if active && listed.length > 0}
    <text class="tip" x={active.dot.x} y={active.dot.y} aria-hidden="true">
      {#each listed as link, i (i)}<tspan data-testid="flow-link" x={active.dot.x} dy="1.5em">{link.label} → {active.target}</tspan>{/each}
      {#if hidden > 0}<tspan data-testid="flow-link" x={active.dot.x} dy="1.5em">+{hidden} more</tspan>{/if}
    </text>
  {/if}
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
    stroke-linecap: round;
    stroke-opacity: var(--line-alpha);
    vector-effect: non-scaling-stroke;
  }

  .hit {
    fill: none;
    stroke: transparent;
    stroke-width: 10px;
    vector-effect: non-scaling-stroke;
    pointer-events: stroke;
  }

  .quiet g:not(.active):not(.tree):not(.lit) {
    opacity: 0.15;
  }

  .focus g:not(.active):not(.lit) {
    opacity: 0.12;
  }

  .nav .line {
    stroke-dasharray: 6 5;
  }

  .cross .line {
    stroke-dasharray: 2 6;
    stroke-opacity: calc(var(--line-alpha) * 0.8);
  }

  .active .line {
    stroke-width: 3.5px;
    stroke-opacity: 1;
  }

  .lit .line {
    stroke: var(--lit);
    stroke-width: 4px;
    stroke-opacity: 1;
  }

  .lit .head {
    fill: var(--lit);
    fill-opacity: 1;
  }

  .head {
    fill: var(--ui-accent);
    fill-opacity: 0.9;
    stroke: var(--ui-accent);
    stroke-opacity: 0.9;
    stroke-width: 2.5px;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }

  .active .head {
    fill-opacity: 1;
  }

  .dot {
    r: calc(3px / var(--zoom));
    fill: var(--ui-text-3, var(--ui-text-2));
    stroke: var(--ui-panel);
    stroke-width: 1.5px;
    vector-effect: non-scaling-stroke;
    pointer-events: all;
    cursor: default;
  }

  .scroll-mark {
    fill: none;
    stroke: var(--ui-accent);
    stroke-width: 2px;
    stroke-linecap: round;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }

  .dot.anchored {
    fill: var(--ui-accent);
  }

  .ring {
    rx: calc(4px / var(--zoom));
    fill: color-mix(in srgb, var(--ui-accent) 8%, transparent);
    stroke: var(--ui-accent);
    stroke-opacity: 0.85;
    stroke-width: 1.5px;
    vector-effect: non-scaling-stroke;
  }

  .dot.nav {
    cursor: pointer;
  }

  .dot:hover {
    r: calc(5px / var(--zoom));
  }

  .count {
    transform: translate(0, calc(-16px / var(--zoom)));
    fill: var(--ui-text-2);
    font-size: calc(11px / var(--zoom));
    paint-order: stroke;
    stroke: var(--ui-backdrop);
    stroke-width: calc(2px / var(--zoom));
    stroke-linejoin: round;
    vector-effect: none;
  }

  .count.hot {
    pointer-events: all;
  }

  .tip {
    transform: translate(calc(12px / var(--zoom)), calc(6px / var(--zoom)));
    fill: var(--ui-text);
    font-size: calc(11px / var(--zoom));
    paint-order: stroke;
    stroke: var(--ui-backdrop);
    stroke-width: calc(3px / var(--zoom));
    stroke-linejoin: round;
    vector-effect: none;
  }

  .outline {
    rx: calc(3px / var(--zoom));
    fill: color-mix(in srgb, var(--ui-accent) 12%, transparent);
    stroke: var(--ui-accent);
    stroke-width: 2.5px;
    vector-effect: non-scaling-stroke;
  }

  .target {
    fill: none;
  }
</style>
