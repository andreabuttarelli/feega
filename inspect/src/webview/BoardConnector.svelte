<script lang="ts">
  import type { Box, Item } from '../../../packages/boards/src/model';
  import { connectorPath, parseConnector } from '../../../packages/boards/src/connector';
  import { boardOf, boards } from './boards-state.svelte';

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item }: Props = $props();

  const content = $derived(parseConnector(item.content));
  const board = $derived(boardOf(boards.open) ?? boards.list.find((one) => one.items.some((it) => it.id === item.id)) ?? null);
  const boxes = $derived<Record<string, Box>>(Object.fromEntries((board?.items ?? []).map((one) => [one.id, { x: one.x, y: one.y, w: one.w, h: one.h }])));
  const path = $derived(content ? connectorPath(content, boxes) : null);
  const startId = $derived(`connector-start-${item.id}`);
  const endId = $derived(`connector-end-${item.id}`);
</script>

{#if content && path}
  <svg class="connector" width={item.w} height={item.h} viewBox={`${item.x} ${item.y} ${item.w} ${item.h}`} data-testid="board-connector">
    <defs>
      <marker id={startId} viewBox="0 0 10 10" refX="1" refY="5" markerWidth="8" markerHeight="8" orient="auto">
        <path d="M10 0 L10 10 L0 5 Z" fill="currentColor" />
      </marker>
      <marker id={endId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
        <path d="M0 0 L10 5 L0 10 Z" fill="currentColor" />
      </marker>
    </defs>
    <path d={path.d} fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" marker-start={content.startArrow ? `url(#${startId})` : undefined} marker-end={content.endArrow ? `url(#${endId})` : undefined} />
    {#if content.label}
      <text x={path.labelAt.x} y={path.labelAt.y - 8} text-anchor="middle" fill="currentColor" font-size="16">{content.label}</text>
    {/if}
  </svg>
{/if}

<style>
  .connector {
    position: absolute;
    left: 0;
    top: 0;
    overflow: visible;
    color: var(--ui-text);
    pointer-events: none;
  }
</style>
