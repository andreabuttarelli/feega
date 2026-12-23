<script lang="ts">
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import Redo2 from '@lucide/svelte/icons/redo-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ImageIcon from '@lucide/svelte/icons/image';
  import LinkIcon from '@lucide/svelte/icons/link';
  import Maximize from '@lucide/svelte/icons/maximize-2';
  import Radius from '@lucide/svelte/icons/square-round-corner';
  import Space from '@lucide/svelte/icons/space';
  import TypeIcon from '@lucide/svelte/icons/type';
  import X from '@lucide/svelte/icons/x';
  import type { Component, Snippet } from 'svelte';
  import type { Palette, Pick } from '../messages';
  import ColorPicker from './ColorPicker.svelte';
  import { ROWS, Control, type NumberRow, type Row } from './controls';
  import Field from './Field.svelte';
  import FeegoMark from './FeegoMark.svelte';
  import { sourceText } from './page-bridge';
  import { Detent, Opens, TILE_LABEL, TILE_ROWS, Tile, colourRowOf, detentAfter, keyboardInset, kindOf, nameOf, opensOf, tilesOf } from './phone-element';

  type Props = {
    pick: Pick;
    palette: Palette;
    editing: boolean;
    more: Snippet;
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
    onlift: (bottom: number) => void;
  };

  let { pick, palette, editing, more, onpreview, onchange, canUndo, canRedo, onundo, onredo, ontext, onask, onclose, ondone, onheight, onlift }: Props = $props();

  const ICONS: Record<Exclude<Tile, Tile.Colour>, Component> = {
    [Tile.Text]: TypeIcon,
    [Tile.Size]: Maximize,
    [Tile.Space]: Space,
    [Tile.Corners]: Radius,
    [Tile.Image]: ImageIcon,
    [Tile.Link]: LinkIcon
  };

  const WEIGHT_LABEL: Record<string, string> = { '300': 'Light', '400': 'Regular', '500': 'Medium', '600': 'Semibold', '700': 'Bold', '800': 'Extra bold' };
  const ALIGN_LABEL: Record<string, string> = { 'text-left': 'Left', 'text-center': 'Center', 'text-right': 'Right' };
  const CHOICE_LABEL: Record<string, Record<string, string>> = { 'font-weight': WEIGHT_LABEL, 'text-align': ALIGN_LABEL };
  const DONE_BAR_PX = 76;
  const PEEK_END = ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'mouseup'] as const;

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
  let draft = $state('');
  let sheetEl = $state<HTMLElement | null>(null);
  let question = $state('');

  const key = $derived(sourceText(pick.source));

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

  $effect(() => {
    if (!editing) {
      lifted = 0;
      return;
    }
    const view = window.visualViewport;
    if (!view) {
      return;
    }
    const lift = () => {
      lifted = keyboardInset({ innerHeight: window.innerHeight, viewHeight: view.height, offsetTop: view.offsetTop });
      onlift(view.offsetTop + view.height - DONE_BAR_PX);
    };
    lift();
    view.addEventListener('resize', lift);
    view.addEventListener('scroll', lift);

    return () => {
      view.removeEventListener('resize', lift);
      view.removeEventListener('scroll', lift);
    };
  });

  $effect(() => {
    const end = () => {
      peeking = false;
      sheetEl?.querySelectorAll('[data-using]').forEach((el) => el.removeAttribute('data-using'));
    };
    PEEK_END.forEach((name) => window.addEventListener(name, end, true));

    return () => PEEK_END.forEach((name) => window.removeEventListener(name, end, true));
  });

  const USING = '.square, input[type="range"], .chips, .num';
  const usingOf = (e: Event) => {
    const touched = (e.target as HTMLElement).closest(USING);
    if (!touched) {
      return;
    }
    touched.setAttribute('data-using', '');
    peeking = true;
  };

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
    if (opensOf(tile) === Opens.More) {
      detent = Detent.Tall;
      return;
    }
    open = tile;
  };

  const numberOf = (row: NumberRow) => row.read(pick.styles);
  const cssOf = (row: NumberRow, n: number) => `${n}${row.unit === 'px' ? 'px' : ''}`;
  const rowsOf = (tile: Tile) => TILE_ROWS[tile].map(rowOf);
  const labelOf = (row: Row, value: string) => CHOICE_LABEL[row.name]?.[value] ?? value;
  const namedChoices = (row: Row & { choices: string[] }) => row.choices.filter((choice) => choice in (CHOICE_LABEL[row.name] ?? {}));

  const ask = () => {
    const text = question.trim();
    if (!text) {
      return;
    }
    question = '';
    onask(text);
  };
</script>

{#if editing}
  <div class="done-bar" style:bottom="{lifted}px" data-testid="phone-done-bar">
    <button type="button" class="done" data-testid="phone-done" onclick={ondone}>Done</button>
  </div>
{:else}
  <section
    class="sheet"
    class:tall={detent === Detent.Tall}
    class:pulling={from !== null}
    class:peeking
    style:transform={pull > 0 ? `translate3d(0, ${pull}px, 0)` : undefined}
    bind:this={sheetEl}
    bind:clientHeight={height}
    role="dialog"
    aria-label={`${nameOf(kind)} options`}
    data-testid="phone-element"
    data-detent={detent}
    data-peeking={peeking ? '' : undefined}
  >
    <div class="head" role="presentation" data-testid="phone-element-grip" onpointerdown={grab} onpointermove={drag} onpointerup={release} onpointercancel={release}>
      <button type="button" class="history" aria-label="Undo" data-testid="phone-undo" disabled={!canUndo} onpointerdown={(e) => e.stopPropagation()} onclick={onundo}><Undo2 size={20} /></button>
      <span class="grip"></span>
      <button type="button" class="history" aria-label="Redo" data-testid="phone-redo" disabled={!canRedo} onpointerdown={(e) => e.stopPropagation()} onclick={onredo}><Redo2 size={20} /></button>
    </div>

    <div class="body">
      <div class="title-row">
        {#if open}
          <button type="button" class="back" aria-label="Back" data-testid="phone-back" onclick={() => (open = null)}><ChevronLeft size={20} /><span>{TILE_LABEL[open]}</span></button>
        {:else if pick.ownText}
          <input class="name" type="text" enterkeyhint="done" autocomplete="off" aria-label={`Text of this ${nameOf(kind).toLowerCase()}`} data-testid="phone-text" bind:value={draft} onchange={() => ontext(draft)} />
        {:else}
          <h1 data-testid="phone-element-name">{nameOf(kind)}</h1>
        {/if}
        <button type="button" class="close" aria-label="Close" data-testid="phone-element-close" onclick={onclose}><X size={18} /></button>
      </div>

      {#if open === null}
        <div class="tiles" data-testid="phone-tiles">
          {#each tiles as tile (tile)}
            <button type="button" class="tile" data-testid={`phone-tile-${tile}`} onclick={() => tapTile(tile)}>
              {#if tile === Tile.Colour}
                <span class="dot" style:background={colourNow || undefined}></span>
              {:else}
                {@const Icon = ICONS[tile]}
                <Icon size={22} />
              {/if}
              <span>{TILE_LABEL[tile]}</span>
            </button>
          {/each}
        </div>
      {:else}
        <div class="control" role="presentation" data-testid="phone-control" onpointerdown={(e) => usingOf(e)} ontouchstart={(e) => usingOf(e)}>
          {#if open === Tile.Colour}
            <div class="picker">
              <ColorPicker value={colourNow} {palette} onchange={(p) => (onpreview(colourRow, p.css), onchange(colourRow, p.css, p.token))} onpreview={(css) => onpreview(colourRow, css)} />
            </div>
          {:else}
            {#each rowsOf(open) as row (row.name)}
              {#if row.control === Control.Number}
                <div class="num" data-row={row.name}>
                  <span class="num-label">{row.name.replace('-all', '').replace('-', ' ')}</span>
                  <Field name={row.name} px={numberOf(row)} unit={row.unit} min={row.range.min} max={row.range.max} onpreview={(value) => onpreview(row, value)} onchange={(value) => onchange(row, value)} />
                  <input
                    class="range"
                    type="range"
                    min={row.range.min}
                    max={Math.min(row.range.max, 400)}
                    step={row.range.step}
                    value={numberOf(row)}
                    aria-label={row.name}
                    data-testid={`phone-range-${row.name}`}
                    oninput={(e) => onpreview(row, cssOf(row, Number(e.currentTarget.value)))}
                    onchange={(e) => onchange(row, cssOf(row, Number(e.currentTarget.value)))}
                  />
                </div>
              {:else if row.control === Control.Choice}
                <div class="chips" role="radiogroup" aria-label={row.name}>
                  {#each namedChoices(row) as choice (choice)}
                    <button type="button" role="radio" aria-checked={row.read(pick.styles) === choice} class="chip" class:on={row.read(pick.styles) === choice} data-testid={`phone-choice-${choice}`} onclick={() => onchange(row, choice)}>{labelOf(row, choice)}</button>
                  {/each}
                </div>
              {/if}
            {/each}
          {/if}
        </div>
      {/if}

      {#if detent === Detent.Tall}
        <div class="more" data-testid="phone-more-list">{@render more()}</div>
      {/if}

      <form class="ask" onsubmit={(e) => (e.preventDefault(), ask())}>
        <FeegoMark size={34} />
        <input type="text" placeholder={`ask Feego about this ${nameOf(kind).toLowerCase()}`} aria-label="Ask Feego" bind:value={question} />
        <button type="submit" class="send" aria-label="Send" data-testid="phone-ask-send"><ArrowUp size={18} /></button>
      </form>
    </div>
  </section>
{/if}

<style>
  .sheet {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 41;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    max-height: calc(100dvh - 52px - env(safe-area-inset-top) - 24px);
    border-top: 1px solid var(--ui-divider);
    border-radius: 28px 28px 0 0;
    background: var(--ui-bg);
    box-shadow: 0 -30px 80px rgb(0 0 0 / 0.5);
    color: var(--ui-text);
    font-size: 16px;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    animation: rise 280ms cubic-bezier(0.16, 1, 0.3, 1);
    transition: opacity 160ms ease-out;
    will-change: transform;
  }

  .sheet.tall {
    height: calc(100dvh - 52px - env(safe-area-inset-top) - 24px);
  }

  .sheet.pulling {
    animation: none;
  }

  .sheet.peeking {
    border-color: transparent;
    background: transparent;
    box-shadow: none;
  }

  .sheet.peeking .head,
  .sheet.peeking .title-row,
  .sheet.peeking .ask,
  .sheet.peeking .more,
  .sheet.peeking .tiles,
  .sheet.peeking .control :global(*:not([data-using]):not(:has([data-using])):not([data-using] *)) {
    visibility: hidden;
  }

  .sheet.peeking :global([data-using]) {
    padding: 8px;
    border-radius: 22px;
    background: var(--ui-bg);
    box-shadow: 0 8px 30px rgb(0 0 0 / 0.4);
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
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
  }

  .history:disabled {
    visibility: hidden;
  }

  .grip {
    display: block;
    width: 38px;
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
    min-height: 54px;
  }

  h1 {
    flex: 1;
    margin: 0;
    font-size: 30px;
    font-weight: 500;
    letter-spacing: -0.045em;
    line-height: 1;
  }

  .name,
  .ask input {
    user-select: text;
    -webkit-user-select: text;
  }

  .name {
    flex: 1;
    min-width: 0;
    height: 54px;
    padding: 0 16px;
    border: 1px solid var(--ui-field-border);
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
  }

  .back {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 4px;
    justify-content: flex-start;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 22px;
    font-weight: 500;
    letter-spacing: -0.03em;
  }

  .close {
    display: grid;
    flex: none;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
  }

  .tiles {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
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
    font-size: 12.5px;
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
    height: 28px;
    background-clip: content-box;
    padding: 8px 0;
  }

  .picker :global(input[type='range']::-webkit-slider-thumb) {
    width: 28px;
    height: 28px;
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
    width: 36px;
    height: 36px;
  }

  .picker :global(input[type='text']) {
    min-height: 44px;
    font-size: 16px;
  }

  .num {
    display: grid;
    grid-template-columns: 1fr 120px;
    align-items: center;
    gap: 6px 12px;
  }

  .num-label {
    color: var(--ui-text-2);
    font-size: 15px;
    text-transform: capitalize;
  }

  .num :global(.field) {
    height: 44px;
    padding: 0 12px;
  }

  .num :global(.field .value) {
    font-size: 16px;
  }

  .num :global(.field .prefix) {
    display: none;
  }

  .range {
    grid-column: 1 / -1;
    width: 100%;
    height: 44px;
    margin: 0;
    background: transparent;
    appearance: none;
  }

  .range::-webkit-slider-runnable-track {
    height: 12px;
    border-radius: 6px;
    background: var(--ui-line-strong);
  }

  .range::-webkit-slider-thumb {
    width: 28px;
    height: 28px;
    margin-top: -8px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.3), 0 1px 3px rgb(0 0 0 / 0.4);
    appearance: none;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .chip {
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    border-radius: 22px;
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: 15px;
  }

  .chip.on {
    background: var(--phone-pick);
    color: #fff;
  }

  .more {
    margin-top: 4px;
    padding-top: 10px;
    border-top: 1px solid var(--ui-divider);
  }

  .ask {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 54px;
    padding: 0 8px;
    border-radius: 27px;
    background: var(--ui-input);
  }

  .ask input {
    flex: 1;
    min-width: 0;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
    outline: none;
  }

  .send {
    display: grid;
    flex: none;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--phone-pick);
    color: #fff;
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
    height: 44px;
    padding: 0 24px;
    border: 0;
    border-radius: 22px;
    background: var(--phone-pick);
    color: #fff;
    font: inherit;
    font-size: 16px;
    font-weight: 500;
  }

  @keyframes rise {
    from {
      transform: translate3d(0, 100%, 0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet {
      animation: none;
      transition: none;
    }
  }
</style>
