<script lang="ts">
  import type { Item } from '../../../packages/boards/src/model';
  import { FILLS, MAX_SHAPE_COLS, MAX_SHAPE_ROWS, SHAPES, ShapeId, parseShape, serializeShape, type ShapeContent } from '../../../packages/boards/src/shape';

  type Props = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

  let { item, editing, onwrite, onleave }: Props = $props();

  const shape = $derived(parseShape(item.content));
  const spec = $derived(shape ? SHAPES[shape.shape] : null);
  const paint = $derived(shape ? FILLS[shape.fill] : null);
  const text = $derived(spec ? spec.textBox(item.w, item.h) : null);
  const rows = $derived(shape?.rows?.length ? shape.rows : [['']]);
  const cols = $derived(Math.max(1, ...rows.map((row) => row.length)));
  const rowH = $derived(item.h / rows.length);
  const colW = $derived(item.w / cols);
  const isSection = $derived(shape?.shape === ShapeId.Section);
  const isTable = $derived(shape?.shape === ShapeId.Table);
  const sectionBar = $derived(spec ? Math.max(24, spec.textBox(item.w, item.h).h) : 0);

  const cells = (source: string[][], rowsAt: number, colsAt: number): string[][] => Array.from({ length: rowsAt }, (_, r) => Array.from({ length: colsAt }, (_, c) => source[r]?.[c] ?? ''));

  function update(patch: Partial<ShapeContent>) {
    if (!shape) {
      return;
    }
    onwrite(serializeShape({ ...shape, ...patch }));
  }

  function setCell(r: number, c: number, value: string) {
    const next = cells(rows, rows.length, cols);
    next[r][c] = value;
    update({ rows: next });
  }

  function addRow() {
    if (rows.length >= MAX_SHAPE_ROWS) {
      return;
    }
    update({ rows: [...cells(rows, rows.length, cols), Array.from({ length: cols }, () => '')] });
  }

  function removeRow() {
    if (rows.length <= 1) {
      return;
    }
    update({ rows: cells(rows, rows.length, cols).slice(0, -1) });
  }

  function addCol() {
    if (cols >= MAX_SHAPE_COLS) {
      return;
    }
    update({ rows: cells(rows, rows.length, cols).map((row) => [...row, '']) });
  }

  function removeCol() {
    if (cols <= 1) {
      return;
    }
    update({ rows: cells(rows, rows.length, cols).map((row) => row.slice(0, -1)) });
  }

  const focusIf = (node: HTMLElement, on: boolean) => {
    if (on) {
      node.focus();
    }
  };

  function escape(e: KeyboardEvent) {
    if (e.key !== 'Escape') {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    onleave();
  }
</script>

{#if shape && spec && paint}
  <div class="shape-box" class:section={isSection} class:editing>
    <svg class="shape" width={item.w} height={item.h} viewBox={`0 0 ${item.w} ${item.h}`} data-testid="board-shape" data-shape={shape.shape}>
      <path class="body" d={spec.path(item.w, item.h)} fill={paint.fill} stroke={paint.stroke} stroke-width="2" vector-effect="non-scaling-stroke" pointer-events={isSection ? 'none' : undefined} />
      {#if isTable}
        {#each rows as row, rowAt (rowAt)}
          {#if rowAt > 0}
            <line x1="0" x2={item.w} y1={rowAt * rowH} y2={rowAt * rowH} stroke={paint.stroke} stroke-width="1" vector-effect="non-scaling-stroke" />
          {/if}
          {#each Array.from({ length: cols }, (_, colAt) => row[colAt] ?? '') as cell, colAt (colAt)}
            {#if colAt > 0}
              <line x1={colAt * colW} x2={colAt * colW} y1={rowAt * rowH} y2={(rowAt + 1) * rowH} stroke={paint.stroke} stroke-width="1" vector-effect="non-scaling-stroke" />
            {/if}
            {#if !editing}
              <text x={colAt * colW + colW / 2} y={rowAt * rowH + rowH / 2} text-anchor="middle" dominant-baseline="middle" fill={paint.ink} font-size="16">{cell}</text>
            {/if}
          {/each}
        {/each}
      {:else if text}
        {#if !editing}
          <foreignObject x={text.x} y={text.y} width={text.w} height={text.h}>
            <div class="label" class:section-label={isSection} style:color={paint.ink}>
              {#if shape.title}<strong>{shape.title}</strong>{/if}
              {#if shape.text && !isSection}<span>{shape.text}</span>{/if}
            </div>
          </foreignObject>
        {/if}
      {/if}
      {#if isSection}
        <path class="section-edge" d={spec.path(item.w, item.h)} fill="none" stroke="transparent" stroke-width="12" vector-effect="non-scaling-stroke" pointer-events="stroke" />
        <rect class="section-title-hit" x="0" y="0" width={item.w} height={sectionBar} fill="transparent" pointer-events="all" />
      {/if}
    </svg>
    {#if editing}
      {#if isTable}
        <div class="table-editor" data-testid="board-table-editor" onkeydown={escape} onpointerdown={(e) => e.stopPropagation()}>
          <div class="cells" style={`grid-template-rows:repeat(${rows.length},1fr)`}>
            {#each cells(rows, rows.length, cols) as row, rowAt (rowAt)}
              {#each row as cell, colAt (colAt)}
                <input
                  class="cell-input"
                  value={cell}
                  aria-label={`Cell ${rowAt + 1}, ${colAt + 1}`}
                  data-testid="board-table-cell"
                  style:color={paint.ink}
                  use:focusIf={rowAt === 0 && colAt === 0}
                  oninput={(e) => setCell(rowAt, colAt, (e.currentTarget as HTMLInputElement).value)}
                />
              {/each}
            {/each}
          </div>
          <div class="table-tools" role="group" aria-label="Table rows and columns">
            <button type="button" data-testid="board-table-add-row" aria-label="Add row" onclick={addRow}>+ Row</button>
            <button type="button" data-testid="board-table-remove-row" aria-label="Remove row" onclick={removeRow}>− Row</button>
            <button type="button" data-testid="board-table-add-col" aria-label="Add column" onclick={addCol}>+ Column</button>
            <button type="button" data-testid="board-table-remove-col" aria-label="Remove column" onclick={removeCol}>− Column</button>
          </div>
        </div>
      {:else if text}
        <div class="editor" style={`left:${text.x}px;top:${text.y}px;width:${text.w}px;height:${text.h}px`} data-testid="board-shape-editor" onkeydown={escape} onpointerdown={(e) => e.stopPropagation()}>
          <input
            class="title-input"
            value={shape.title}
            placeholder={isSection ? 'Section title' : 'Title'}
            aria-label="Shape title"
            data-testid="board-shape-title"
            style:color={paint.ink}
            use:focusIf={true}
            oninput={(e) => update({ title: (e.currentTarget as HTMLInputElement).value })}
          />
          {#if !isSection}
            <textarea
              class="text-input"
              value={shape.text}
              placeholder="Text"
              aria-label="Shape text"
              data-testid="board-shape-text"
              style:color={paint.ink}
              oninput={(e) => update({ text: (e.currentTarget as HTMLTextAreaElement).value })}
            ></textarea>
          {/if}
        </div>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .shape-box {
    color: var(--ui-text);
    position: relative;
    width: 100%;
    height: 100%;
  }

  .shape-box.section {
    pointer-events: none;
  }

  .shape-box.section .editor,
  .shape-box.section .table-editor {
    pointer-events: auto;
  }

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

  .label.section-label {
    align-items: flex-start;
    justify-content: center;
    padding: 0 4px;
    font-size: 24px;
    text-align: left;
  }

  .section-label strong {
    font-weight: 400;
  }

  .label:not(.section-label) strong {
    font-weight: 600;
  }

  .editor {
    position: absolute;
    display: flex;
    flex-direction: column;
    gap: 2px;
    box-sizing: border-box;
    overflow: hidden;
  }

  .title-input,
  .text-input,
  .cell-input {
    width: 100%;
    min-width: 0;
    padding: 0 4px;
    border: 0;
    border-radius: 3px;
    background: transparent;
    font: inherit;
    outline: none;
  }

  .title-input {
    font-size: 18px;
    font-weight: 600;
    flex: none;
  }

  .text-input {
    flex: 1;
    resize: none;
    font-size: 16px;
    line-height: 1.25;
    overflow: hidden;
  }

  .title-input:focus,
  .text-input:focus,
  .cell-input:focus {
    background: color-mix(in srgb, var(--ui-accent) 14%, transparent);
  }

  .table-editor {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
  }

  .cells {
    display: grid;
    width: 100%;
    height: 100%;
  }

  .cell-input {
    height: 100%;
    box-sizing: border-box;
    font-size: 16px;
    text-align: center;
  }

  .table-tools {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    display: flex;
    gap: 2px;
    white-space: nowrap;
  }

  .table-tools button {
    height: calc(24px / var(--zoom, 1));
    padding: 0 calc(6px / var(--zoom, 1));
    border: 0;
    border-radius: calc(5px / var(--zoom, 1));
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
    font-size: calc(11px / var(--zoom, 1));
    cursor: pointer;
  }

  .table-tools button:hover {
    background: var(--ui-input);
  }
</style>
