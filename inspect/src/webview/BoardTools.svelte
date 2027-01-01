<script lang="ts">
  import AppWindow from '@lucide/svelte/icons/app-window';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import MessageSquarePlus from '@lucide/svelte/icons/message-square-plus';
  import FileText from '@lucide/svelte/icons/file-text';
  import ImageIcon from '@lucide/svelte/icons/image';
  import LayoutTemplate from '@lucide/svelte/icons/layout-template';
  import ComponentIcon from '@lucide/svelte/icons/component';
  import LinkIcon from '@lucide/svelte/icons/link';
  import Maximize from '@lucide/svelte/icons/maximize';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import TypeIcon from '@lucide/svelte/icons/type';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { FRAME_PRESETS, customSize, type FrameSize } from '../../../packages/boards/src/frame';
  import type { ComponentRow } from '../host/component-list';
  import { Size } from './sizes';
  import { BoardTool, splitTools } from './board-bar';
  import Shapes from '@lucide/svelte/icons/shapes';
  import { Route } from '../../../packages/boards/src/connector';
  import { SHAPES, ShapeId } from '../../../packages/boards/src/shape';
  import ShapeGlyph from './ShapeGlyph.svelte';
  import type { DiagramPick } from './board-tools.svelte';
  import { toolShown } from './app-state.svelte';
  import { boardTools } from './board-tools.svelte';
  import { boards } from './boards-state.svelte';
  import ComponentPicker from './ComponentPicker.svelte';

  type Props = { room: number; adds?: boolean; onchat?: () => void };

  let { room, adds = true, onchat }: Props = $props();

  const MORE = 'more';
  const EDGE_PX = 8;
  const POP_GAP_PX = 8;
  const DEVICE_CHOICES = [Size.Desktop, Size.Tablet, Size.Phone];

  type Open = BoardTool | typeof MORE | null;

  const LABEL: Record<BoardTool, string> = {
    [BoardTool.Text]: 'Add text',
    [BoardTool.Image]: 'Add image',
    [BoardTool.Link]: 'Add link',
    [BoardTool.Doc]: 'Add doc',
    [BoardTool.View]: 'Add app view',
    [BoardTool.Frame]: 'Add graphic frame',
    [BoardTool.Component]: 'Add component',
    [BoardTool.Shapes]: 'Add shape'
  };

  type ShapeChoice = { id: string; label: string; icon: string; pick: DiagramPick };

  const SHAPE_CHOICES: ShapeChoice[] = [
    ...Object.values(ShapeId).map((shape) => ({ id: shape, label: SHAPES[shape].label, icon: shape, pick: { kind: 'shape' as const, shape } })),
    { id: 'elbow', label: 'Elbow arrow', icon: 'elbow', pick: { kind: 'connector' as const, route: Route.Elbow } },
    { id: 'straight', label: 'Straight line', icon: 'straight', pick: { kind: 'connector' as const, route: Route.Straight } }
  ];

  const GRID_COLS = 4;

  const ICON = {
    [BoardTool.Text]: TypeIcon,
    [BoardTool.Image]: ImageIcon,
    [BoardTool.Link]: LinkIcon,
    [BoardTool.Doc]: FileText,
    [BoardTool.View]: AppWindow,
    [BoardTool.Frame]: LayoutTemplate,
    [BoardTool.Component]: ComponentIcon,
    [BoardTool.Shapes]: Shapes
  };

  const api = $derived(boardTools.api);
  let stage = $state<number | null>(null);
  const split = $derived(splitTools(stage ?? room));
  let open = $state<Open>(null);
  let shownTool = $state<BoardTool | null>(null);
  let anchor = $state<HTMLElement | null>(null);
  let pop = $state<HTMLElement | null>(null);
  let left = $state(0);
  let picker = $state<HTMLInputElement | null>(null);
  let route = $state('/');
  let device = $state<Size>(Size.Phone);
  let group = $state<HTMLElement | null>(null);
  let grid = $state<HTMLElement | null>(null);

  $effect(() => {
    const around = group?.closest('[data-testid=action-pill]')?.closest<HTMLElement>('[data-testid=chat-stage]');
    if (!around) {
      return;
    }
    const watch = new ResizeObserver(() => (stage = around.clientWidth - 2 * EDGE_PX));
    watch.observe(around);

    return () => watch.disconnect();
  });

  const frameBlocked = $derived(boards.frames?.ok === false ? boards.frames.reason : null);
  const needsPopover = (tool: BoardTool) => [BoardTool.Link, BoardTool.View, BoardTool.Frame, BoardTool.Component, BoardTool.Shapes].includes(tool);

  function close() {
    open = null;
    shownTool = null;
  }

  function place() {
    const strip = pop?.offsetParent as HTMLElement | null;
    if (!pop || !anchor || !strip) {
      return;
    }
    const from = strip.getBoundingClientRect();
    const at = anchor.getBoundingClientRect();
    const wanted = at.left - from.left;
    const lowest = EDGE_PX - from.left;
    const highest = window.innerWidth - EDGE_PX - from.left - pop.offsetWidth;
    left = Math.max(lowest, Math.min(wanted, highest));
  }

  $effect(() => {
    void shownTool;
    void pop;
    place();
  });

  $effect(() => {
    if (open === BoardTool.Shapes) {
      grid?.querySelector<HTMLButtonElement>('button')?.focus();
    }
  });

  function choose(tool: BoardTool, el: HTMLElement) {
    if (tool === BoardTool.Frame && frameBlocked) {
      return;
    }
    if (!needsPopover(tool)) {
      close();
      tool === BoardTool.Text && api?.text();
      tool === BoardTool.Doc && api?.doc();
      tool === BoardTool.Image && picker?.click();

      return;
    }
    if (shownTool === tool) {
      close();

      return;
    }
    anchor = el;
    open = tool;
    shownTool = tool;
  }

  function pickShape(choice: ShapeChoice) {
    api?.place(choice.pick);
    close();
  }

  function gridKeys(e: KeyboardEvent) {
    const buttons = [...((e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button'))];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? GRID_COLS : e.key === 'ArrowUp' ? -GRID_COLS : e.key === 'Home' ? -buttons.length : e.key === 'End' ? buttons.length : 0;
    if (step === 0) {
      return;
    }
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : Math.max(0, Math.min(buttons.length - 1, at + step));
    buttons[next]?.focus();
  }

  function more(el: HTMLElement) {
    if (open === MORE) {
      close();

      return;
    }
    anchor = el;
    open = MORE;
    shownTool = null;
  }

  function fromMenu(tool: BoardTool) {
    if (!needsPopover(tool)) {
      choose(tool, anchor!);

      return;
    }
    if (tool === BoardTool.Frame && frameBlocked) {
      return;
    }
    open = tool;
    shownTool = tool;
  }

  function submitLink(e: SubmitEvent) {
    e.preventDefault();
    const field = (e.currentTarget as HTMLFormElement).elements.namedItem('url') as HTMLInputElement;
    const typed = field.value.trim();
    typed && api?.link(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`);
    close();
  }

  function submitView(e: SubmitEvent) {
    e.preventDefault();
    api?.view(route, device);
    close();
  }

  function addFrame(size: FrameSize) {
    api?.frame(size);
    close();
  }

  function submitCustom(e: SubmitEvent) {
    e.preventDefault();
    const form = new FormData(e.currentTarget as HTMLFormElement);
    const size = customSize(String(form.get('w') ?? ''), String(form.get('h') ?? ''));
    size && addFrame(size);
  }

  function pickComponent(row: ComponentRow) {
    api?.component(row);
    close();
  }

  function chosenFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    file && api?.imageFile(file);
    input.value = '';
  }

  function away(e: PointerEvent) {
    const target = e.target as HTMLElement | null;
    open !== null && !pop?.contains(target) && !group?.contains(target) && !target?.closest?.('[data-testid=board-more]') && close();
  }

  function keys(e: KeyboardEvent) {
    open !== null && e.key === 'Escape' && (e.stopPropagation(), close());
  }

  function arrows(e: KeyboardEvent) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) {
      return;
    }
    const all = [...(group?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    all[(at + step + all.length) % all.length]?.focus();
  }
</script>

<svelte:window onpointerdown={away} onkeydowncapture={keys} />

{#if adds}
<span class="sep" aria-hidden="true"></span>
<div class="group" role="toolbar" aria-label="Add to board" data-testid="board-adder" bind:this={group} onkeydown={arrows}>
  {#each split.shown.filter(toolShown) as tool (tool)}
    {@const Icon = ICON[tool]}
    <button
      type="button"
      class="tip"
      class:on={shownTool === tool}
      aria-label={LABEL[tool]}
      data-tip={tool === BoardTool.Frame && frameBlocked ? frameBlocked : LABEL[tool]}
      data-testid={`board-add-${tool}`}
      disabled={tool === BoardTool.Frame && frameBlocked !== null}
      onclick={(e) => choose(tool, e.currentTarget)}
    ><Icon size={15} /></button>
  {/each}
  {#if split.hidden.some(toolShown)}
    <button type="button" class="tip" class:on={open === MORE} aria-label="More tools" aria-haspopup="menu" aria-expanded={open === MORE} data-tip="More tools" data-testid="board-more" onclick={(e) => more(e.currentTarget)}><Ellipsis size={15} /></button>
  {/if}
</div>
<span class="sep" aria-hidden="true"></span>
{/if}
{#if onchat}
  <button type="button" class="tip" aria-label="Add to chat" data-tip="Add to chat" data-testid="board-add-chat" onclick={onchat}><MessageSquarePlus size={15} /></button>
{/if}
<button type="button" class="tip" aria-label="Undo" data-tip="Undo (⌘Z)" data-testid="board-undo" onclick={() => api?.undo()}><Undo2 size={15} /></button>
<button type="button" class="tip" aria-label="Redo" data-tip="Redo (⇧⌘Z)" data-testid="board-redo" onclick={() => api?.redo()}><Redo2 size={15} /></button>
<button type="button" class="tip" aria-label="Zoom to fit" data-tip="Zoom to fit" data-testid="board-fit" onclick={() => api?.fit()}><Maximize size={15} /></button>
<input bind:this={picker} class="file" type="file" accept="image/*" aria-label="Choose an image" data-testid="board-image-input" onchange={chosenFile} />

{#if open !== null && api}
  <div class="pop" bind:this={pop} style={`left:${left}px`} role="presentation" data-testid="board-popover">
    {#if open === MORE}
      <div class="menu" role="menu" aria-label="More tools" data-testid="board-more-menu">
        {#each split.hidden.filter(toolShown) as tool (tool)}
          {@const Icon = ICON[tool]}
          <button type="button" role="menuitem" disabled={tool === BoardTool.Frame && frameBlocked !== null} data-testid={`board-more-${tool}`} onclick={() => fromMenu(tool)}><Icon size={14} /><span>{LABEL[tool]}</span></button>
        {/each}
      </div>
    {:else if open === BoardTool.Link}
      <form class="line" onsubmit={submitLink}>
        <!-- svelte-ignore a11y_autofocus -->
        <input name="url" type="text" placeholder="Paste a link" aria-label="Link address" data-testid="board-link-input" autofocus />
      </form>
    {:else if open === BoardTool.View}
      <form class="line" data-testid="board-view-picker" onsubmit={submitView}>
        <select aria-label="Page" data-testid="board-view-page" bind:value={route}>
          {#each api.pages as page (page.route)}<option value={page.route}>{page.label}</option>{/each}
        </select>
        <select aria-label="Device" data-testid="board-view-device" bind:value={device}>
          {#each DEVICE_CHOICES as choice (choice)}<option value={choice}>{choice}</option>{/each}
        </select>
        <button type="submit" class="go" data-testid="board-view-add">Add</button>
      </form>
    {:else if open === BoardTool.Frame}
      <div class="presets" data-testid="board-frame-presets">
        {#each FRAME_PRESETS as preset (preset.id)}
          <button type="button" class="preset" data-testid="board-frame-preset" data-preset={preset.id} onclick={() => addFrame(preset)}>{preset.label} <em>{preset.w}×{preset.h}</em></button>
        {/each}
        <form class="custom" onsubmit={submitCustom} data-testid="board-frame-custom">
          <input name="w" type="text" inputmode="numeric" placeholder="W" aria-label="Frame width" data-testid="board-frame-w" />
          <span>×</span>
          <input name="h" type="text" inputmode="numeric" placeholder="H" aria-label="Frame height" data-testid="board-frame-h" />
          <button type="submit" class="preset" data-testid="board-frame-custom-add">Add</button>
        </form>
      </div>
    {:else if open === BoardTool.Component}
      <ComponentPicker rows={api.components} onpick={pickComponent} />
    {:else if open === BoardTool.Shapes}
      <div class="shape-grid" role="menu" tabindex="-1" aria-label="Shapes" data-testid="board-shapes-grid" bind:this={grid} onkeydown={gridKeys}>
        {#each SHAPE_CHOICES as choice (choice.id)}
          <button type="button" role="menuitem" class="tip" aria-label={choice.label} data-tip={choice.label} data-testid={`board-shape-${choice.id}`} onclick={() => pickShape(choice)}><ShapeGlyph icon={choice.icon} /></button>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .group {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .sep {
    flex: none;
    width: 1px;
    height: 18px;
    margin: 0 2px;
    background: var(--ui-divider);
  }

  button {
    position: relative;
    display: grid;
    place-items: center;
    flex: none;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  button:hover:not(:disabled),
  button.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .tip:not(.on):hover::after,
  .tip:not(.on):focus-visible::after {
    content: attr(data-tip);
    position: absolute;
    bottom: calc(100% + 10px);
    left: 50%;
    z-index: 40;
    padding: 4px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 12%, transparent), 0 4px 14px color-mix(in srgb, #000 20%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-xs);
    white-space: nowrap;
    pointer-events: none;
    transform: translateX(-50%);
  }

  .file {
    display: none;
  }

  .pop {
    position: absolute;
    bottom: calc(100% + 8px);
    z-index: 30;
    padding: 6px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent), 0 12px 32px color-mix(in srgb, #000 28%, transparent);
    max-height: calc(100vh - 120px);
    overflow-y: auto;
  }

  .shape-grid {
    display: grid;
    grid-template-columns: repeat(4, 28px);
    gap: 2px;
  }

  .menu {
    display: flex;
    flex-direction: column;
    min-width: 180px;
  }

  .menu button {
    display: flex;
    justify-content: flex-start;
    gap: 8px;
    width: auto;
    height: 28px;
    padding: 0 8px;
    font-size: var(--ui-text-sm);
  }

  .line {
    display: flex;
    gap: 2px;
    margin: 0;
  }

  input[name='url'],
  .line select {
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-accent);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  input[name='url'] {
    width: 220px;
  }

  .go,
  .preset {
    width: auto;
    padding: 0 10px;
    font-size: var(--ui-text-sm);
    white-space: nowrap;
  }

  .go {
    background: var(--ui-accent);
    color: #fff;
  }

  .presets {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
  }

  .preset {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }

  .preset em {
    color: var(--ui-text-3);
    font-style: normal;
  }

  .custom {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    padding-top: 4px;
  }

  .custom input {
    width: 60px;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }
</style>
