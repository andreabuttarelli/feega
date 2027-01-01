<script lang="ts">
  import type { Item } from '../../../packages/boards/src/model';
  import { connectorPath, parseConnector, serializeConnector } from '../../../packages/boards/src/connector';
  import { readBoxes } from './board-boxes';
  import { boards } from './boards-state.svelte';

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item, editing, onwrite, onleave }: Props = $props();

  const PAD = 1;
  const LABEL_INPUT_WIDTH_PX = 160;
  const LABEL_INPUT_HEIGHT_PX = 24;

  const content = $derived(parseConnector(item.content));
  const boxes = $derived(readBoxes()());
  const path = $derived(content ? connectorPath(content, boxes) : null);
  const selected = $derived(boards.selected.includes(item.id));
  const frame = $derived(path ? { x: path.box.x - PAD, y: path.box.y - PAD, w: Math.max(1, path.box.w) + PAD * 2, h: Math.max(1, path.box.h) + PAD * 2 } : null);
  const startId = $derived(`connector-start-${item.id}`);
  const endId = $derived(`connector-end-${item.id}`);

  const focus = (node: HTMLElement) => {
    node.focus();
  };

  function setLabel(value: string) {
    if (!content) {
      return;
    }
    onwrite(serializeConnector({ ...content, label: value }));
  }

  function keys(e: KeyboardEvent) {
    if (e.key !== 'Escape' && e.key !== 'Enter') {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    onleave();
  }
</script>

{#if content && path && frame}
  <div class="connector" class:on={selected} style={`left:${frame.x - item.x}px;top:${frame.y - item.y}px;width:${frame.w}px;height:${frame.h}px`}>
    <svg width={frame.w} height={frame.h} viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`} data-testid="board-connector">
      <defs>
        <marker id={startId} viewBox="0 0 10 10" refX="2" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M8 1 L2 5 L8 9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        </marker>
        <marker id={endId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M2 1 L8 5 L2 9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        </marker>
      </defs>
      <path d={path.d} fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" marker-start={content.startArrow ? `url(#${startId})` : undefined} marker-end={content.endArrow ? `url(#${endId})` : undefined} />
      {#if content.label && !editing}
        <text x={path.labelAt.x} y={path.labelAt.y} text-anchor="middle" dominant-baseline="central" fill="currentColor" font-size="16">{content.label}</text>
      {/if}
    </svg>
    {#if editing}
      <input
        class="label-input"
        value={content.label}
        aria-label="Connector label"
        data-testid="board-connector-label"
        style={`left:${path.labelAt.x - frame.x}px;top:${path.labelAt.y - frame.y}px;width:${LABEL_INPUT_WIDTH_PX}px;height:${LABEL_INPUT_HEIGHT_PX}px`}
        use:focus
        oninput={(e) => setLabel((e.currentTarget as HTMLInputElement).value)}
        onkeydown={keys}
      />
    {/if}
  </div>
{/if}

<style>
  .connector {
    position: absolute;
    color: var(--ui-text);
    pointer-events: none;
  }

  .connector.on {
    color: var(--ui-accent);
  }

  .connector text {
    paint-order: stroke;
    stroke: var(--ui-bg, #0f0f0f);
    stroke-width: 12px;
    stroke-linejoin: round;
  }

  .connector svg {
    display: block;
    overflow: visible;
  }

  .label-input {
    position: absolute;
    box-sizing: border-box;
    padding: 0 6px;
    border: 1px solid var(--ui-accent);
    border-radius: 4px;
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
    pointer-events: auto;
    transform: translate(-50%, -100%);
    outline: none;
  }
</style>
