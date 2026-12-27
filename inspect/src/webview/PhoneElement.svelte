<script lang="ts">
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import Blend from '@lucide/svelte/icons/blend';
  import Copy from '@lucide/svelte/icons/copy';
  import LayoutIcon from '@lucide/svelte/icons/layout-grid';
  import MoreIcon from '@lucide/svelte/icons/ellipsis';
  import PaintBucket from '@lucide/svelte/icons/paint-bucket';
  import Trash from '@lucide/svelte/icons/trash-2';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ImageIcon from '@lucide/svelte/icons/image';
  import LinkIcon from '@lucide/svelte/icons/link';
  import Maximize from '@lucide/svelte/icons/maximize-2';
  import Radius from '@lucide/svelte/icons/square-round-corner';
  import Space from '@lucide/svelte/icons/space';
  import TypeIcon from '@lucide/svelte/icons/type';
  import X from '@lucide/svelte/icons/x';
  import { onMount, tick, untrack, type Component, type Snippet } from 'svelte';
  import { StructureOp } from '@feega/live-edit/structure';
  import type { FontChoice, Palette, Pick } from '../messages';
  import FontPicker from './FontPicker.svelte';
  import ColorPicker from './ColorPicker.svelte';
  import { ROWS, Control, type Row } from './controls';
  import PhoneImage from './PhoneImage.svelte';
  import PhoneLink from './PhoneLink.svelte';
  import PhoneMore from './PhoneMore.svelte';
  import PhoneRows from './PhoneRows.svelte';
  import PhoneAsk from './PhoneAsk.svelte';
  import { sourceText } from './page-bridge';
  import type { PhoneAsking } from './preview-gate';
  import { HOLD_MS, Phase, Press, stepHold } from './phone-hold';
  import type { Scales } from '@feega/live-edit/theme-scales';
  import { Detent, Place, type Scope, Tile, colourRowOf, closeKeyboard, detentAfter, keyboardInset, kindOf, nameOf, offsetTopOf, rowsOf, tileLabelOf, tilesOf, undoScroll } from './phone-element';
  import { colourTitle } from './fill-titles';
  import { trackBeside } from './beside';

  type Props = {
    pick: Pick;
    palette: Palette;
    editing: boolean;
    advanced: Snippet;
    onfade?: () => void;
    images: string[];
    previews: Record<string, string>;
    onpreview: (row: Row, value: string) => void;
    onchange: (row: Row, value: string, token?: string) => void;
    canUndo: boolean;
    canRedo: boolean;
    onundo: () => void;
    onredo: () => void;
    ontext: (value: string) => void;
    onask: (text: string) => void;
    onclose: () => void;
    ondone: () => void;
    onheight: (px: number) => void;
    onlift: (bottom: number, grew?: number) => void;
    asking?: PhoneAsking | null;
    onfont: (font: FontChoice) => void;
    onstructure: (op: StructureOp) => void;
    place?: Place;
    scope?: Scope | null;
    scales?: Scales | null;
    focusTick?: number;
    above?: Snippet;
    bar?: Snippet;
  };

  let lowered = $state(false);
  let framed = $state(false);

  onMount(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => (framed = true)));
    return () => cancelAnimationFrame(frame);
  });
  let { pick, palette, editing, advanced, onfade = () => undefined, images, previews, onpreview, onchange, canUndo, canRedo, onundo, onredo, ontext, onask, onclose, ondone, onheight, onlift, asking = null, onfont, onstructure, place = Place.Sheet, scope = null, scales = null, focusTick = 0, above, bar }: Props = $props();

  const column = $derived(place === Place.Column);
  const ALL_CONTROLS = 'all controls';

  const ICONS: Record<Exclude<Tile, Tile.Colour>, Component> = {
    [Tile.Text]: TypeIcon,
    [Tile.Size]: Maximize,
    [Tile.Space]: Space,
    [Tile.Corners]: Radius,
    [Tile.Image]: ImageIcon,
    [Tile.Link]: LinkIcon,
    [Tile.Background]: PaintBucket,
    [Tile.Effects]: Blend,
    [Tile.Layout]: LayoutIcon,
    [Tile.More]: MoreIcon
  };

  const DONE_BAR_PX = 76;
  const KEYBOARD_CLOSE_MS = 600;
  const FIELDS = 'input, textarea, [contenteditable]';
  const PEEK_END = ['pointerup', 'pointercancel', 'touchend', 'touchcancel'] as const;

  const rowOf = (name: string) => ROWS.find((row) => row.name === name)!;
  const kind = $derived(kindOf({ tag: pick.tag, ownText: pick.ownText, elements: pick.elements, display: pick.styles.display ?? '', inlineText: pick.inlineText }));
  const tiles = $derived(tilesOf(kind));
  const colourRow = $derived(rowOf(colourRowOf(kind)));
  const colourNow = $derived(colourRow.control === Control.Colour ? colourRow.read(pick.styles) : '');

  let detent = $state<Detent.Low | Detent.Tall>(Detent.Low);
  let open = $state<Tile | null>(null);
  let peeking = $state(false);
  let from = $state<number | null>(null);
  let pull = $state(0);
  let height = $state(0);
  let lifted = $state(0);
  let shown = { bottom: 0, height: 0 };
  let draft = $state('');
  const COLUMN_TILES = 3;
  let sheetEl = $state<HTMLElement | null>(null);

  const key = $derived(sourceText(pick.source));
  const textHeight = $derived(Math.round(pick.rect.height));

  $effect(() => {
    key;
    open = null;
    detent = Detent.Low;
  });

  $effect(() => {
    draft = pick.rendered ?? '';
  });

  $effect(() => {
    onheight(editing ? 0 : height);
  });

  const TEXT_LINES = '.name, .words, .alt input';
  const endLine = (e: KeyboardEvent) => {
    const field = e.target as HTMLElement;
    e.key === 'Enter' && !e.isComposing && field.matches(TEXT_LINES) && field.blur();
  };

  const showField = () => {
    const field = document.activeElement;
    sheetEl?.contains(field) && field?.scrollIntoView({ block: 'center' });
  };

  $effect(() => {
    const view = window.visualViewport;
    if (column || !view) {
      return;
    }
    const writing = editing;
    const lift = () => {
      const offsetTop = offsetTopOf(view);
      const bottom = offsetTop + view.height - DONE_BAR_PX;
      const opened = lifted === 0;
      lifted = keyboardInset({ innerHeight: window.innerHeight, viewHeight: view.height, offsetTop });
      writing && lifted > 0 && onlift(bottom, opened ? undefined : shown.bottom - bottom);
      writing || void tick().then(showField);
      shown = { bottom, height: textHeight };
      undoScroll();
    };
    const settle = () => view.height < window.innerHeight && !document.activeElement?.matches(FIELDS) && closeKeyboard();
    untrack(lift);
    view.addEventListener('resize', lift);
    view.addEventListener('scroll', lift);

    return () => {
      view.removeEventListener('resize', lift);
      view.removeEventListener('scroll', lift);
      writing && setTimeout(settle, KEYBOARD_CLOSE_MS);
    };
  });

  $effect(() => {
    const grew = textHeight - shown.height;
    if (!editing || untrack(() => lifted) === 0 || grew === 0) {
      return;
    }
    untrack(() => onlift(shown.bottom, grew));
    shown.height = textHeight;
  });

  const CONTINUOUS = '.square, input[type="range"]';
  let phase = Phase.Idle;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let held: HTMLElement | null = null;
  let origin = { x: 0, y: 0 };
  let startValue = '';

  const fade = () => {
    phase = stepHold(phase, { press: Press.Timer });
    if (phase !== Phase.Faded || !held) {
      return;
    }
    held.setAttribute('data-using', '');
    peeking = true;
    onfade();
  };

  const pressDown = (e: PointerEvent) => {
    if (column) {
      return;
    }
    const touched = (e.target as HTMLElement).closest<HTMLElement>(CONTINUOUS);
    if (!touched) {
      return;
    }
    held = touched;
    origin = { x: e.clientX, y: e.clientY };
    startValue = (touched as HTMLInputElement).value;
    phase = stepHold(Phase.Idle, { press: Press.Down });
    clearTimeout(timer);
    timer = setTimeout(fade, HOLD_MS);
  };

  const keepValue = () => {
    if (held instanceof HTMLInputElement && held.value !== startValue) {
      held.value = startValue;
      held.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };

  const pressMove = (e: PointerEvent) => {
    phase = stepHold(phase, { press: Press.Move, dx: e.clientX - origin.x, dy: e.clientY - origin.y });
    if (phase !== Phase.Scrolling) {
      return;
    }
    clearTimeout(timer);
    keepValue();
  };

  const pressEnd = () => {
    clearTimeout(timer);
    phase === Phase.Scrolling && keepValue();
    phase = stepHold(phase, { press: Press.Up });
    peeking = false;
    sheetEl?.querySelectorAll('[data-using]').forEach((el) => el.removeAttribute('data-using'));
  };

  $effect(() => {
    window.addEventListener('pointermove', pressMove, true);
    PEEK_END.forEach((name) => window.addEventListener(name, pressEnd, true));

    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', pressMove, true);
      PEEK_END.forEach((name) => window.removeEventListener(name, pressEnd, true));
    };
  });

  const grab = (e: PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    from = e.clientY;
  };

  const drag = (e: PointerEvent) => {
    if (from !== null) {
      pull = e.clientY - from;
    }
  };

  const release = () => {
    if (from === null) {
      return;
    }
    const next = detentAfter(detent, pull);
    from = null;
    pull = 0;
    if (next === Detent.Closed) {
      onclose();
      return;
    }
    detent = next;
  };

  const tapTile = (tile: Tile) => {
    if (tile === Tile.More && !column) {
      detent = Detent.Tall;
      return;
    }
    open = tile;
  };

  const tilesShown = $derived(detent === Detent.Tall ? tiles.filter((tile) => tile !== Tile.More) : tiles);
  const FONT_TILE = Tile.Text;
</script>

{#if editing}
  <div class="done-bar" class:column style:bottom={column ? undefined : `${lifted}px`} data-testid="phone-done-bar">
    <button type="button" class="done" data-testid="phone-done" onclick={ondone}>done</button>
  </div>
  {#if column}<div class="pillbar"><PhoneAsk about={nameOf(kind).toLowerCase()} chip={nameOf(kind)} {focusTick} {onask} /></div>{/if}
{:else}
  {#if column && bar}<button type="button" class="scrim" class:lowered aria-label="Close the controls" data-testid="controls-scrim" onclick={onclose}></button>{/if}
  <section
    class="sheet"
    class:column
    class:paneled={column && bar !== undefined}
    class:lowered
    class:tall={detent === Detent.Tall && !column}
    class:asked={asking !== null}
    class:peeking
    style:transform={pull > 0 ? `translate3d(0, ${pull}px, 0)` : undefined}
    bind:this={sheetEl}
    bind:clientHeight={height}
    role="dialog"
    aria-label={`${nameOf(kind)} options`}
    data-testid="phone-element"
    style:--keys={`${lifted}px`}
    data-detent={detent}
    data-peeking={peeking ? '' : undefined}
  >
    {#if !column}<div class="head" role="presentation" data-testid="phone-element-grip" onpointerdown={grab} onpointermove={drag} onpointerup={release} onpointercancel={release}>
      <button type="button" class="history" aria-label="Undo" data-testid="phone-undo" disabled={!canUndo} onpointerdown={(e) => e.stopPropagation()} onclick={onundo}><Undo2 size={20} /></button>
      <button type="button" class="history" aria-label="Redo" data-testid="phone-redo" disabled={!canRedo} onpointerdown={(e) => e.stopPropagation()} onclick={onredo}><Redo2 size={20} /></button>
      <span class="grip"></span>
      <button type="button" class="history" aria-label={`Duplicate this ${nameOf(kind)}`} data-testid="phone-duplicate" onpointerdown={(e) => e.stopPropagation()} onclick={() => onstructure(StructureOp.Duplicate)}><Copy size={20} /></button>
      <button type="button" class="history" aria-label={`Delete this ${nameOf(kind)}`} data-testid="phone-delete" onpointerdown={(e) => e.stopPropagation()} onclick={() => onstructure(StructureOp.Delete)}><Trash size={20} /></button>
    </div>{/if}

    <div class="body" role="presentation" onpointerdown={pressDown} onkeydown={endLine}>
      <div class="title-row" role="presentation" onclick={() => (lowered = false)}>
        {#if open}
          <button type="button" class="back" aria-label="Back" data-testid="phone-back" onclick={() => (open = null)}><ChevronLeft size={20} /><span>{open === Tile.More ? ALL_CONTROLS : tileLabelOf(open, kind)}</span></button>
        {:else if pick.ownText && !column}
          <input class="name" type="text" enterkeyhint="done" autocomplete="off" aria-label={`Text of this ${nameOf(kind).toLowerCase()}`} data-testid="phone-text" bind:value={draft} onchange={() => ontext(draft)} />
        {:else}
          <h1 data-testid="phone-element-name">{nameOf(kind)}</h1>
        {/if}
        {#if column && !open}
          <button type="button" class="history" aria-label={`Duplicate this ${nameOf(kind)}`} data-testid="phone-duplicate" onclick={() => onstructure(StructureOp.Duplicate)}><Copy size={20} /></button>
          <button type="button" class="history" aria-label={`Delete this ${nameOf(kind)}`} data-testid="phone-delete" onclick={() => onstructure(StructureOp.Delete)}><Trash size={20} /></button>
        {/if}
        <button type="button" class="close" aria-label="Close" data-testid="phone-element-close" onclick={onclose}><X size={18} /></button>
      </div>

      {#if column && open === null && pick.ownText}
        <input class="name text" type="text" enterkeyhint="done" autocomplete="off" aria-label={`Text of this ${nameOf(kind).toLowerCase()}`} data-testid="phone-text" bind:value={draft} onchange={() => ontext(draft)} />
      {/if}

      {#if column && scope && !bar}
        <div class="scope" role="radiogroup" aria-label="Where the change lands" data-testid="controls-scope">
          <button type="button" role="radio" aria-checked={scope.all} class:on={scope.all} onclick={scope.onall}>every size</button>
          <button type="button" role="radio" aria-checked={!scope.all} class:on={!scope.all} onclick={scope.onthis}>{scope.label}</button>
        </div>
      {/if}

      {#if column && bar}
        <div class="panel" data-testid="controls-panel" use:trackBeside>{#if framed}{@render bar()}{/if}</div>
      {:else if open === null}
        <div class="tiles" style:grid-template-columns={`repeat(${column ? COLUMN_TILES : Math.ceil(tiles.length / 2)}, minmax(0, 1fr))`} data-testid="phone-tiles">
          {#each tilesShown as tile (tile)}
            <button type="button" class="tile" data-testid={`phone-tile-${tile}`} onclick={() => tapTile(tile)}>
              {#if tile === Tile.Colour}
                <span class="dot" style:background={colourNow || undefined}></span>
              {:else}
                {@const Icon = ICONS[tile]}
                <Icon size={22} />
              {/if}
              <span>{column && tile === Tile.More ? ALL_CONTROLS : tileLabelOf(tile, kind)}</span>
            </button>
          {/each}
        </div>
      {:else}
        <div class="control" data-testid="phone-control">
          {#if open === Tile.Colour}
            <div class="picker">
              <ColorPicker value={colourNow} {palette} title={colourTitle(colourRow.name)} onchange={(p) => (onpreview(colourRow, p.css), onchange(colourRow, p.css, p.token))} onpreview={(css) => onpreview(colourRow, css)} />
            </div>
          {:else if open === Tile.Image}
            <PhoneImage {pick} {images} {previews} />
            <PhoneRows {pick} {palette} names={rowsOf(open, kind)} {scales} {onpreview} {onchange} />
          {:else if open === Tile.Link}
            <PhoneLink {pick} />
          {:else if open === Tile.More}
            {@render advanced()}
          {:else}
            {#if open === FONT_TILE}<div class="font" data-row="font-family"><span>font</span><FontPicker family={(pick.styles['font-family'] ?? '').split(',')[0].replace(/["']/g, '').trim()} project={palette.fonts} onpick={onfont} /></div>{/if}
            {#key open}<PhoneRows {pick} {palette} names={rowsOf(open, kind)} {scales} {onpreview} {onchange} />{/key}
          {/if}
        </div>
      {/if}

      {#if detent === Detent.Tall && open === null}
        <div class="more" data-testid="phone-more-list"><PhoneMore {pick} {palette} {kind} {advanced} {onpreview} {onchange} {onstructure} /></div>
      {/if}

      {#if !column}<PhoneAsk about={nameOf(kind).toLowerCase()} {onask} />{/if}
    </div>

    {#if column}
      {#if above}{@render above()}{/if}
      <div class="pillbar"><PhoneAsk about={nameOf(kind).toLowerCase()} chip={nameOf(kind)} {focusTick} onask={(text) => ((lowered = bar !== undefined), onask(text))} /></div>
    {/if}

    {#if asking}
      <div class="asking" role="alertdialog" aria-label="Question about this change" data-testid="phone-asking">
        <p>{asking.words.sentence}{asking.leaving ? ' It is not saved yet.' : ''}</p>
        <div class="choices">
          <button type="button" class="all" data-testid="phone-asking-all" onclick={asking.onall}>{asking.words.all}</button>
          {#if asking.words.here}<button type="button" data-testid="phone-asking-here" onclick={asking.onhere}>{asking.words.here}</button>{/if}
          <button type="button" data-testid="phone-asking-cancel" onclick={asking.oncancel}>Cancel</button>
        </div>
      </div>
    {/if}
  </section>
{/if}

<style>
  .sheet {
    --fade: 180ms;
    position: fixed;
    right: 0;
    bottom: var(--keys);
    left: 0;
    z-index: 41;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    max-height: calc(100dvh - 52px - env(safe-area-inset-top) - 24px - var(--keys));
    border-top: 1px solid var(--ui-divider);
    border-radius: 28px 28px 0 0;
    background: var(--ui-bg);
    box-shadow: 0 -30px 80px rgb(0 0 0 / 0.5);
    color: var(--ui-text);
    font-size: var(--sh-t16);
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    animation: rise 280ms cubic-bezier(0.16, 1, 0.3, 1);
    transition: background-color var(--fade), border-color var(--fade), box-shadow var(--fade);
    will-change: transform;
  }

  .sheet.tall {
    height: calc(100dvh - 52px - env(safe-area-inset-top) - 24px - var(--keys));
  }

  .sheet.tall.asked .body {
    padding-bottom: calc(160px + env(safe-area-inset-bottom));
  }

  .sheet :global(.head),
  .asking,
  .sheet :global(.body *) {
    transition: opacity var(--fade);
  }

  .sheet.peeking {
    border-color: transparent;
    background: transparent;
    box-shadow: none;
  }

  .sheet.peeking :global(.head),
  .sheet.peeking .asking,
  .sheet.peeking :global(.body *:not([data-using]):not(:has([data-using])):not([data-using] *)) {
    opacity: 0;
    pointer-events: none;
  }

  .sheet.peeking :global([data-using]) {
    border-radius: 22px;
    background: var(--ui-bg);
    box-shadow: 0 0 0 8px var(--ui-bg), 0 8px 30px 8px rgb(0 0 0 / 0.4);
  }

  .head {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    padding: 4px 12px 0;
    touch-action: none;
  }

  .history {
    display: grid;
    place-items: center;
    width: var(--sh-h44);
    height: var(--sh-h44);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
  }

  .history:disabled {
    opacity: 0.3;
  }

  .font {
    display: grid;
    grid-template-columns: 1fr 180px;
    align-items: center;
    min-height: var(--sh-h48);
    color: var(--ui-text-2);
    font-size: var(--sh-t16);
  }

  .font :global(.font-field) {
    height: var(--sh-h48);
  }

  .font :global(.font-input) {
    height: var(--sh-h48);
    font-size: var(--sh-t16);
  }

  .font :global(.font-trigger) {
    width: var(--sh-h44);
  }

  .grip {
    display: block;
    width: var(--sh-h38);
    height: 5px;
    margin: 0;
    padding: 0;
    border-radius: 3px;
    background: var(--ui-line-strong);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 14px;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 4px 20px calc(24px + env(safe-area-inset-bottom));
    overscroll-behavior: contain;
  }

  .title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: var(--sh-h54);
  }

  h1 {
    flex: 1;
    margin: 0;
    font-size: var(--sh-t30);
    font-weight: 500;
    letter-spacing: -0.045em;
    line-height: 1;
  }

  .name {
    user-select: text;
    -webkit-user-select: text;
  }

  .name {
    flex: 1;
    min-width: 0;
    height: var(--sh-h54);
    padding: 0 16px;
    border: 1px solid var(--ui-field-border);
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t16);
  }

  .back {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 4px;
    justify-content: flex-start;
    height: var(--sh-h44);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t22);
    font-weight: 500;
    letter-spacing: -0.03em;
  }

  .asking {
    position: absolute;
    right: 12px;
    bottom: calc(12px + env(safe-area-inset-bottom));
    left: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    box-shadow: 0 0 0 12px var(--ui-bg);
    color: var(--ui-text);
  }

  .asking p {
    margin: 0;
    font-size: var(--ui-text-sm);
  }

  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .choices button {
    min-height: var(--sh-h44);
    padding: 0 16px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-bg);
    color: var(--ui-text);
    font: inherit;
  }

  .choices .all {
    background: var(--ui-accent);
    color: #fff;
  }

  .close {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--sh-h44);
    height: var(--sh-h44);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
  }

  .tiles {
    display: grid;
    gap: 8px;
  }

  .tile {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    height: 70px;
    padding: 0;
    border: 0;
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t12-5);
  }

  .dot {
    width: 22px;
    height: 22px;
    border: 2px solid #fff;
    border-radius: 50%;
    background: var(--ui-accent);
  }

  .control {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .picker {
    display: flex;
    justify-content: center;
  }

  .picker :global(.picker) {
    width: 100%;
    gap: 14px;
  }

  .picker :global(.square) {
    height: 180px;
  }

  .picker :global(input[type='range']) {
    height: var(--sh-h28);
    background-clip: content-box;
    padding: 8px 0;
  }

  .picker :global(input[type='range']::-webkit-slider-thumb) {
    width: var(--sh-h28);
    height: var(--sh-h28);
  }

  .picker :global(.save) {
    display: none;
  }

  .picker :global(.swatches) {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding-bottom: 4px;
  }

  .picker :global(.swatches .chip) {
    flex: none;
    width: var(--sh-h36);
    height: var(--sh-h36);
  }

  .picker :global(input[type='text']) {
    min-height: var(--sh-h44);
    font-size: var(--sh-t16);
  }

  .more {
    margin-top: 4px;
    padding-top: 10px;
    border-top: 1px solid var(--ui-divider);
  }

  .done-bar {
    position: fixed;
    right: 0;
    left: 0;
    z-index: 41;
    display: flex;
    justify-content: flex-end;
    box-sizing: border-box;
    height: 76px;
    padding: 12px calc(16px + env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) 16px;
    background: var(--ui-bg);
    border-top: 1px solid var(--ui-divider);
  }

  .done {
    min-width: 96px;
    height: var(--sh-h44);
    padding: 0 24px;
    border: 0;
    border-radius: 22px;
    background: var(--phone-pick);
    color: #fff;
    font: inherit;
    font-size: var(--sh-t16);
    font-weight: 500;
  }

  .sheet.column {
    position: relative;
    z-index: auto;
    flex: 1;
    min-height: 0;
    max-height: none;
    border-top: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    animation: none;
  }

  .sheet.column .grip {
    visibility: hidden;
  }

  .sheet.column .body {
    padding-bottom: 12px;
  }

  .sheet.column .tile {
    height: var(--sh-h84);
    font-size: var(--sh-t13);
  }

  .sheet.column h1 {
    font-size: var(--sh-t36);
  }

  .sheet.paneled {
    --sheet-pad-top: 10px;
    --sheet-gap: 8px;
    --sheet-pad-bottom: 10px;
    --ui-input: var(--sh-panel);
    --ui-input-hover: color-mix(in srgb, #ffffff 6%, var(--sh-panel));
    --ui-field-border: rgb(255 255 255 / 0.11);
    --ui-field-border-hover: rgb(255 255 255 / 0.24);
    --ui-divider: rgb(255 255 255 / 0.08);
    --ui-thumb: var(--sh-raised);
    --ui-thumb-ink: #ffffff;
    position: absolute;
    inset: 10% 0 0;
    flex: none;
    border-top: 1px solid rgb(255 255 255 / 0.12);
    border-radius: 16px 16px 0 0;
    background: var(--sh-card);
    box-shadow: 0 -8px 24px rgb(0 0 0 / 0.38), inset 0 1px 0 rgb(255 255 255 / 0.06);
    contain: layout style paint;
    will-change: auto;
    animation: panel-rise 160ms cubic-bezier(0.22, 1, 0.36, 1) both;
    transition: none;
    pointer-events: auto;
  }

  .sheet.paneled.lowered {
    inset: 50% 0 0;
  }

  .scrim {
    position: absolute;
    inset: 0;
    padding: 0;
    border: 0;
    background: rgb(0 0 0 / 0.45);
    cursor: pointer;
    pointer-events: auto;
    animation: scrim-in 160ms ease both;
    transition: opacity 160ms ease;
  }

  .scrim.lowered {
    opacity: 0;
    pointer-events: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet.paneled,
    .scrim {
      animation: none;
      transition: none;
    }
  }

  .sheet.paneled .history {
    width: 28px;
    height: 28px;
    border-radius: 7px;
    color: var(--ui-text-2);
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .sheet.paneled .history:hover {
    background: rgb(255 255 255 / 0.08);
    color: var(--ui-text);
  }

  .sheet.paneled .close {
    width: 28px;
    height: 28px;
    border-radius: 7px;
    background: rgb(255 255 255 / 0.07);
    color: var(--ui-text-2);
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .sheet.paneled .close:hover {
    background: rgb(255 255 255 / 0.14);
    color: var(--ui-text);
  }

  .sheet.paneled .pillbar {
    padding: 10px 12px 12px;
    border-top: 1px solid var(--ui-divider);
    background: var(--chat-surface);
  }

  .sheet.paneled .body {
    gap: 0;
    padding: 0;
    overflow: hidden;
  }

  .sheet.paneled .title-row {
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 8px 12px;
  }

  .sheet.paneled h1 {
    font-size: 13.5px;
    font-weight: 600;
    letter-spacing: -0.01em;
    text-transform: capitalize;
  }

  .sheet.column.paneled .name.text {
    box-sizing: border-box;
    width: calc(100% - 24px);
    height: 32px;
    margin: 0 12px 10px;
    padding: 0 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: 8px;
    background: var(--ui-input);
    box-shadow: none;
    color: var(--ui-text);
    font-size: 13px;
    transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
  }

  .sheet.column.paneled .name.text:hover {
    border-color: var(--ui-field-border-hover);
  }

  .sheet.column.paneled .name.text:focus {
    border-color: var(--ui-accent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-accent) 24%, transparent);
    outline: none;
  }

  .panel {
    --ui-hit: var(--sh-h32);
    --ui-row: var(--sh-h32);
    --ui-text-sm: var(--sh-t12);
    --ui-text-md: var(--sh-t13);
    flex: 1;
    min-height: 0;
    padding-bottom: 12px;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    contain: layout style paint;
    border-top: 1px solid var(--ui-divider);
    font-size: var(--sh-t12);
  }

  .sheet.column .name.text {
    flex: none;
    width: 100%;
    box-sizing: border-box;
  }

  .pillbar {
    flex: none;
    padding: 8px 16px 16px;
  }

  .scope {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .scope button {
    height: var(--sh-h36);
    padding: 0 14px;
    border: 0;
    border-radius: 18px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-t13-5);
  }

  .scope button.on {
    background: var(--ui-accent);
    color: #fff;
  }

  .scope span {
    color: var(--ui-text-2);
    font-size: var(--sh-t12-5);
  }

  .done-bar.column ~ .pillbar {
    margin-top: auto;
  }

  .done-bar.column {
    background: none;
    position: static;
    height: auto;
    border-top: 0;
    padding: 8px 16px;
  }

  @keyframes rise {
    from {
      transform: translate3d(0, 100%, 0);
    }
  }

  @keyframes panel-rise {
    from {
      opacity: 0;
      transform: translate3d(0, 18px, 0);
    }
    to {
      opacity: 1;
      transform: translate3d(0, 0, 0);
    }
  }

  @keyframes scrim-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet {
      animation: none;
      transition: none;
    }
  }
</style>
