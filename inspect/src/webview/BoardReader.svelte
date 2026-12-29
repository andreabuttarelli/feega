<script lang="ts">
  import { onMount } from 'svelte';
  import { browserFrames } from '../../../packages/board-render/src/browser-frames';
  import type { ReadFile } from '../../../packages/board-render/src/project';
  import { BOARDS_DIR, ItemKind, hull, type Board } from '../../../packages/boards/src/model';
  import { boardRenderSource } from './board-render-source';
  import { tilesOf, type Tile } from './board-frame';
  import { labelRoom } from './board-label';
  import { VIEWS } from './board-kinds';
  import CanvasShell from './CanvasShell.svelte';

  type Shot = { picture: string | null; older: boolean };

  type Props = { board: Board; shots: Record<string, Shot>; tooLarge: string[]; read: () => Promise<ReadFile> };

  let { board, shots, tooLarge, read }: Props = $props();

  const PAD = 48;
  const NARROW_PX = 700;
  const WIDE_INSETS = { top: 40, right: 40, bottom: 88, left: 40 };
  const NARROW_INSETS = { top: 32, right: 16, bottom: 32, left: 16 };
  const EMPTY_WORLD = { x: 0, y: 0, width: 1200, height: 700 };

  const narrow = window.innerWidth < NARROW_PX;
  const shown = $derived(board.items.filter((one) => !one.hidden));
  const tiles = $derived(tilesOf(shown, board.id, null, []));
  const loose = $derived(shown.filter((one) => !tiles.some((tile) => tile.key === one.id)));
  const spread = $derived(hull(shown));
  const bounds = $derived(spread ? { x: spread.x - PAD, y: spread.y - PAD, width: spread.w + 2 * PAD, height: spread.h + 2 * PAD } : EMPTY_WORLD);

  let drawings = $state<Record<string, string | null>>({});

  const needsDrawing = (tile: Tile): boolean => tile.item.kind === ItemKind.Frame && !tooLarge.includes(tile.key) && (!shots[tile.key]?.picture || shots[tile.key].older);

  onMount(async () => {
    const wanted = tiles.filter(needsDrawing);
    if (wanted.length === 0) {
      return;
    }
    const files = await read();
    const draw = browserFrames({ compiler: boardRenderSource, read: files, nonce: () => crypto.randomUUID() });
    for (const tile of wanted) {
      drawings[tile.key] = await draw(`${BOARDS_DIR}/${board.id}/${tile.item.source}`);
    }
  });

  const drawing = (tile: Tile): boolean => needsDrawing(tile) && drawings[tile.key] === undefined;
</script>

<div class="reader" data-testid="board-reader">
  <CanvasShell
    frames={tiles}
    {bounds}
    label={`Board ${board.title}`}
    testid="board-canvas"
    insets={narrow ? NARROW_INSETS : WIDE_INSETS}
    zoombar={!narrow}
    panMode
    frameLabel={(tile) => VIEWS[tile.item.kind].name(tile.item)}
    hitOf={(tile) => ({ enabled: true, label: VIEWS[tile.item.kind].name(tile.item) })}
    onopen={() => undefined}
    onclose={() => undefined}
    labelRoom={(tile) => labelRoom(tile.item, shown)}
  >
    {#snippet card(tile: Tile)}
      {@const shot = shots[tile.key]}
      {#if drawings[tile.key]}
        <iframe class="still" sandbox="" srcdoc={drawings[tile.key]} title="" tabindex="-1" data-testid="board-frame-drawing"></iframe>
      {:else if shot?.picture}
        <img class="still" src={shot.picture} alt="" draggable="false" decoding="async" data-testid="board-frame-picture" />
        {#if shot.older && !drawing(tile)}<span class="older">Older picture</span>{/if}
      {:else if tooLarge.includes(tile.key)}
        <span class="note" data-testid="board-too-large">Too large to show here</span>
      {:else if drawing(tile)}
        <span class="note">Drawing…</span>
      {:else}
        <span class="note" data-testid="board-cannot-draw">Choose Edit to see this one</span>
      {/if}
    {/snippet}
    {#snippet world()}
      {#each loose as item (item.id)}
        {@const Body = VIEWS[item.kind].view}
        <div class="item" data-testid="board-item" data-kind={item.kind} style={`left:${item.x}px;top:${item.y}px;width:${item.w}px;height:${item.h}px`}>
          {#if tooLarge.includes(item.id)}
            <span class="note" data-testid="board-too-large">Too large to show here</span>
          {:else}
            <Body {item} editing={false} onwrite={() => undefined} onleave={() => undefined} />
          {/if}
        </div>
      {/each}
    {/snippet}
  </CanvasShell>
</div>

<style>
  .reader {
    --ui-bg: #080808;
    --ui-panel: #141414;
    --ui-canvas-bg: #0d0d0d;
    --ui-backdrop: #0d0d0d;
    --canvas-bg: #0d0d0d;
    --canvas-dot: rgb(241 239 233 / 0.12);
    --ui-input: #1f1f1f;
    --ui-text: #f1efe9;
    --ui-text-2: #b9b4aa;
    --ui-text-3: #96928a;
    --ui-accent: #1f5eff;
    --ui-accent-text: #7aa2ff;
    --ui-divider: rgb(241 239 233 / 0.12);
    --ui-mono: ui-monospace, SFMono-Regular, Menlo, monospace;
    --ui-radius-xs: 2px;
    --ui-radius-sm: 4px;
    --ui-radius-md: 6px;
    --ui-radius-lg: 10px;
    --ui-radius-full: 9999px;
    --ui-dur-fast: 120ms;
    --ui-text-xs: 11px;
    --top-row: 0px;
    position: relative;
    height: 100%;
    color: var(--ui-text);
  }

  .reader :global(.card[data-state]) {
    background: var(--ui-panel);
    outline: none;
    animation: none;
  }

  .item {
    position: absolute;
    container-type: inline-size;
  }

  .still {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    border: 0;
    object-fit: cover;
    object-position: top left;
    pointer-events: none;
  }

  .older {
    position: absolute;
    right: 8px;
    bottom: 8px;
    padding: 2px 8px;
    border-radius: var(--ui-radius-full);
    background: rgb(13 13 13 / 0.75);
    color: #fff;
    font-size: calc(12px / var(--zoom, 1));
  }

  .note {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    padding: 12px;
    box-sizing: border-box;
    color: var(--ui-text-2);
    font-size: min(9cqw, calc(13px / var(--zoom, 1)));
    text-align: center;
  }
</style>
