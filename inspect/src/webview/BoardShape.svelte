<script lang="ts">
  import type { Item } from '../../../packages/boards/src/model';
  import { FILLS, SHAPES, ShapeId, parseShape } from '../../../packages/boards/src/shape';

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item }: Props = $props();

  const shape = $derived(parseShape(item.content));
  const spec = $derived(shape ? SHAPES[shape.shape] : null);
  const paint = $derived(shape ? FILLS[shape.fill] : null);
  const text = $derived(spec ? spec.textBox(item.w, item.h) : null);
  const rows = $derived(shape?.rows?.length ? shape.rows : [['']]);
  const cols = $derived(Math.max(1, ...rows.map((row) => row.length)));
  const rowH = $derived(item.h / rows.length);
  const colW = $derived(item.w / cols);
</script>

{#if shape && spec && paint}
  <svg class="shape" width={item.w} height={item.h} viewBox={`0 0 ${item.w} ${item.h}`} data-testid="board-shape" data-shape={shape.shape}>
    <path d={spec.path(item.w, item.h)} fill={paint.fill} stroke={paint.stroke} stroke-width="2" vector-effect="non-scaling-stroke" />
    {#if shape.shape === ShapeId.Table}
      {#each rows as row, rowAt (rowAt)}
        {#if rowAt > 0}
          <line x1="0" x2={item.w} y1={rowAt * rowH} y2={rowAt * rowH} stroke={paint.stroke} stroke-width="1" vector-effect="non-scaling-stroke" />
        {/if}
        {#each Array.from({ length: cols }, (_, colAt) => row[colAt] ?? '') as cell, colAt (colAt)}
          {#if colAt > 0}
            <line x1={colAt * colW} x2={colAt * colW} y1={rowAt * rowH} y2={(rowAt + 1) * rowH} stroke={paint.stroke} stroke-width="1" vector-effect="non-scaling-stroke" />
          {/if}
          <text x={colAt * colW + colW / 2} y={rowAt * rowH + rowH / 2} text-anchor="middle" dominant-baseline="middle" fill={paint.ink} font-size="16">{cell}</text>
        {/each}
      {/each}
    {:else if text}
      <foreignObject x={text.x} y={text.y} width={text.w} height={text.h}>
        <div class="label" style:color={paint.ink}>
          {#if shape.title}<strong>{shape.title}</strong>{/if}
          {#if shape.text}<span>{shape.text}</span>{/if}
        </div>
      </foreignObject>
    {/if}
  </svg>
{/if}

<style>
  .shape {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .label {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    font-size: 18px;
    line-height: 1.25;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .label strong {
    font-weight: 600;
  }
</style>
