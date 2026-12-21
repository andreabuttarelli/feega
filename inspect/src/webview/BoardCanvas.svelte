<script lang="ts">
  import ClipboardList from '@lucide/svelte/icons/clipboard-list';
  import CanvasShell from './CanvasShell.svelte';
  import type { Bounds } from './canvas-layout';
  import type { Placed } from './canvas-live';
  import { BOARD_MESSAGE, BoardEvent, boardPage } from './board-page';
  import { boardFile, type Board } from './boards-mock';
  import { pickOnBoard } from './boards-state.svelte';
  import type { Pick } from '../messages';

  type Props = { board: Board; focus: string | null };

  let { board, focus }: Props = $props();

  const FOCUS_PAD = 220;
  const REM = 16;
  const NO_FRAMES: Placed[] = [];

  const whole = $derived<Bounds>({ x: -40, y: -60, width: board.width + 80, height: board.height + 140 });
  const focused = $derived(board.items.find((one) => one.id === focus) ?? null);
  const start = $derived<Bounds>(focused ? { x: focused.x - FOCUS_PAD, y: focused.y - FOCUS_PAD, width: focused.w + 2 * FOCUS_PAD, height: focused.h + 2 * FOCUS_PAD } : whole);
  const page = $derived(boardPage(board));
  let frame = $state<HTMLIFrameElement | null>(null);
  let entered = $state(false);

  const pickOf = (raw: Record<string, any>, viewport: number): Pick => {
    const line = raw.line as number;
    const source = { file: raw.file ?? boardFile(board), line, col: 1 };

    return {
      source,
      component: { ...source, col: 1 },
      tag: raw.tag,
      rect: raw.rect,
      styles: raw.styles,
      classes: raw.classes,
      rem: REM,
      viewport,
      ownText: raw.ownText,
      inlineText: raw.ownText,
      elements: 1,
      name: raw.name,
      parentWidth: raw.parentWidth,
      instances: 1,
      instanceIndex: 0,
      usage: { index: 0, count: 1 },
      classCount: 0,
      ancestors: raw.component ? [{ source, name: raw.component }] : []
    };
  };

  function heard(event: MessageEvent) {
    const data = event.data;
    if (event.source !== frame?.contentWindow || data?.source !== BOARD_MESSAGE || data.event !== BoardEvent.Pick) {
      return;
    }
    pickOnBoard(data.pick ? pickOf(data.pick, board.width) : null);
  }

  function select() {
    if (focus) {
      entered = true;
      frame?.contentWindow?.postMessage({ source: BOARD_MESSAGE, event: BoardEvent.Select, id: focus }, '*');
    }
  }
</script>

<svelte:window onmessage={heard} />

<CanvasShell
  frames={NO_FRAMES}
  bounds={whole}
  startBounds={start}
  label={`Board ${board.title}`}
  testid="board-canvas"
  frameLabel={() => ''}
  hitOf={() => ({ enabled: false, title: '', label: '' })}
  onopen={() => undefined}
  onclose={() => ((entered = false), pickOnBoard(null))}
>
  {#snippet card()}{/snippet}
  {#snippet world()}
    <span class="name" style={`left:0;top:-44px`}>{board.title}<em>{boardFile(board)}</em></span>
    <iframe bind:this={frame} class="page" title={board.title} srcdoc={page} data-testid="board-page" style={`width:${board.width}px;height:${board.height}px`} onload={select}></iframe>
    {#if !entered}<button type="button" class="hit" aria-label="Edit the board" data-testid="board-enter" style={`width:${board.width}px;height:${board.height}px`} onclick={() => (entered = true)}></button>{/if}
  {/snippet}
  {#snippet hud()}
    {#if board.items.length === 0}
      <div class="empty" data-testid="board-empty"><ClipboardList size={20} strokeWidth={1.5} /><b>{board.title}</b><span>Agents place notes, images and docs here.</span></div>
    {/if}
  {/snippet}
</CanvasShell>

<style>
  .page {
    position: absolute;
    left: 0;
    top: 0;
    border: 0;
    border-radius: 12px;
    background: #18181b;
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 8%, transparent),
      0 4px 18px color-mix(in srgb, #000 12%, transparent);
  }

  .hit {
    position: absolute;
    left: 0;
    top: 0;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
  }

  .name {
    position: absolute;
    display: flex;
    align-items: baseline;
    gap: 12px;
    color: var(--ui-text-2);
    font-size: 24px;
    white-space: nowrap;
  }

  .name em {
    color: var(--ui-text-3, var(--ui-text-2));
    font-size: 18px;
    font-style: normal;
  }

  .empty {
    position: absolute;
    top: 50%;
    left: 50%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    transform: translate(-50%, -50%);
  }

  .empty b {
    color: var(--ui-text);
    font-weight: 600;
  }
</style>
