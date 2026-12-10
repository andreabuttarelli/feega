<script lang="ts">
  import './flow.css';
  import type { Funnel } from '$lib/admin/funnel';
  import { Tone } from '$lib/admin/funnel-steps';
  import { layoutSankey } from '$lib/admin/sankey-layout';
  import type { Tip } from './chart-format';
  import ChartTooltip from './ChartTooltip.svelte';
  import { placeTooltip } from './chart-hover';

  type Hover = { kind: 'node' | 'link'; key: string } | null;

  let { funnel, selected = $bindable('') }: { funnel: Funnel; selected?: string } = $props();

  const WIDTH = 1240;
  const LABEL_ROOM = 290;
  const HEIGHT = 430;
  const NODE_WIDTH = 14;
  const GAP = 12;
  const MIN_HEIGHT = 3;
  const LABEL_MIN_HEIGHT = 12;
  const TWO_LINES_HEIGHT = 30;
  const LINE_HEIGHT = 14;
  const LABEL_OFFSET = 8;
  const TIP_OFFSET = 14;

  let hover = $state<Hover>(null);
  let spot = $state({ left: 0, top: 0 });
  let tipWidth = $state(0);

  const layout = $derived(layoutSankey(funnel.nodes, funnel.links, { width: WIDTH - LABEL_ROOM, height: HEIGHT, nodeWidth: NODE_WIDTH, gap: GAP, minHeight: MIN_HEIGHT }));
  const toneOf = $derived(new Map(funnel.nodes.map((node) => [node.id, node.tone])));
  const labelOf = $derived(new Map(funnel.nodes.map((node) => [node.id, node.label])));

  const linkKey = (source: string, target: string) => `${source}>${target}`;
  const fill = (tone: Tone | undefined) => (tone === Tone.Lost ? 'var(--fx-lost)' : 'var(--fx-kept)');

  function tipOf(current: NonNullable<Hover>): Tip {
    if (current.kind === 'node') {
      const detail = funnel.details[current.key];

      return {
        title: detail.label,
        rows: [
          { swatch: 'none', label: 'Installs', value: String(detail.count) },
          { swatch: 'none', label: 'Of previous step', value: detail.ofPrevious === null ? '-' : `${detail.ofPrevious}%` },
          { swatch: 'none', label: 'Of all installs', value: `${detail.ofTotal}%` }
        ]
      };
    }

    const link = funnel.links.find((entry) => linkKey(entry.source, entry.target) === current.key);
    const from = funnel.details[link?.source ?? ''];
    const to = funnel.details[link?.target ?? ''];
    const value = link?.value ?? 0;
    const percent = (whole: number) => (whole === 0 ? 0 : Math.round((value / whole) * 1000) / 10);

    return {
      title: `${from?.label} to ${to?.label}`,
      rows: [
        { swatch: 'none', label: 'Installs', value: String(value) },
        { swatch: 'none', label: `Of ${from?.label}`, value: `${percent(from?.count ?? 0)}%` },
        { swatch: 'none', label: 'Of all installs', value: `${percent(funnel.total)}%` }
      ]
    };
  }

  function move(event: PointerEvent, next: Hover) {
    const box = (event.currentTarget as Element).closest('.sankey')?.getBoundingClientRect();

    if (!box) {
      return;
    }

    hover = next;
    spot = { left: placeTooltip(event.clientX - box.left + TIP_OFFSET, tipWidth, box.width).left, top: event.clientY - box.top + TIP_OFFSET };
  }

  const leave = () => (hover = null);
  const pick = (id: string) => (selected = selected === id ? '' : id);
  const lit = (kind: 'node' | 'link', key: string) => hover?.kind === kind && hover.key === key;
  const press = (event: KeyboardEvent, id: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pick(id);
    }
  };
</script>

<div class="sankey">
  <div class="scroll-x">
    <svg viewBox="0 0 {WIDTH} {HEIGHT}" role="group" aria-label="Flow of installs through the steps" class="flow">
      {#each layout.links as link (linkKey(link.source, link.target))}
        <path
          d={link.path}
          class="ribbon"
          class:lit={lit('link', linkKey(link.source, link.target))}
          style="fill: {fill(toneOf.get(link.target))}"
          data-testid="sankey-link"
          role="img"
          aria-label="{labelOf.get(link.source)} to {labelOf.get(link.target)}: {link.value}"
          onpointermove={(event) => move(event, { kind: 'link', key: linkKey(link.source, link.target) })}
          onpointerleave={leave}
        />
      {/each}
      {#each layout.nodes as node (node.id)}
        <g
          class="node"
          class:picked={selected === node.id}
          class:lit={lit('node', node.id)}
          data-testid="sankey-node"
          data-node={node.id}
          role="button"
          tabindex="0"
          aria-pressed={selected === node.id}
          aria-label="{labelOf.get(node.id)}: {node.count} installs"
          onclick={() => pick(node.id)}
          onkeydown={(event) => press(event, node.id)}
          onpointermove={(event) => move(event, { kind: 'node', key: node.id })}
          onpointerleave={leave}
        >
          <rect x={node.x} y={node.y} width={node.width} height={node.height} rx="2" style="fill: {fill(toneOf.get(node.id))}" />
          {#if node.height >= TWO_LINES_HEIGHT}
            <text x={node.x + node.width + LABEL_OFFSET} y={node.y + node.height / 2 - LINE_HEIGHT / 2} class="label" dominant-baseline="middle">{labelOf.get(node.id)}</text>
            <text x={node.x + node.width + LABEL_OFFSET} y={node.y + node.height / 2 + LINE_HEIGHT / 2} class="label num" dominant-baseline="middle">{node.count}</text>
          {:else if node.height >= LABEL_MIN_HEIGHT}
            <text x={node.x + node.width + LABEL_OFFSET} y={node.y + node.height / 2} class="label" dominant-baseline="middle">{labelOf.get(node.id)} <tspan class="num">{node.count}</tspan></text>
          {/if}
        </g>
      {/each}
    </svg>
  </div>
  <ChartTooltip tip={hover ? tipOf(hover) : { title: '', rows: [] }} left={spot.left} top={spot.top} visible={hover !== null} bind:width={tipWidth} />
</div>

<style>
  .sankey {
    position: relative;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: var(--fd-card);
    padding: 16px;
  }

  .scroll-x {
    overflow-x: auto;
  }

  .flow {
    display: block;
    min-width: 1000px;
    width: 100%;
    height: auto;
  }

  .ribbon {
    opacity: 0.28;
    transition: opacity 0.12s ease;
  }

  .ribbon.lit {
    opacity: 0.6;
  }

  .node {
    cursor: pointer;
    outline: none;
  }

  .node rect {
    stroke: transparent;
    stroke-width: 2;
  }

  .node.lit rect {
    stroke: var(--fx-blue);
  }

  .node.picked rect,
  .node:focus-visible rect {
    stroke: var(--fx-orange);
  }

  .label {
    fill: var(--sx-ink);
    font-size: 11px;
    paint-order: stroke;
    stroke: var(--fd-card);
    stroke-width: 3px;
    stroke-linejoin: round;
  }

  .num,
  .label.num {
    fill: var(--sx-ink-2);
    font-variant-numeric: tabular-nums;
  }
</style>
