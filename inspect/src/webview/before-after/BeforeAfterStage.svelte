<script lang="ts">
  import { untrack } from 'svelte';
  import { canvasFrame } from '../../page-effects';
  import { BRIDGE_READY } from '../../messages';
  import ChevronsLeftRight from '@lucide/svelte/icons/chevrons-left-right';
  import Segmented from '../Segmented.svelte';
  import { pageUrlOf } from '../app-address';
  import { diffOffThread } from '../pixel-diff-thread';
  import { SIZES, Size } from '../sizes';
  import { frameSync } from './frame-sync';
  import { firstChangedRow, rasterOfFrame, rasterOfPicture } from './raster';
  import { RESOLVERS } from './resolvers.svelte';
  import { TITLE_ID, keepMode, lastMode } from './before-after.svelte';
  import { Load, SideState, type Side } from './side';
  import type { Source } from './source';
  import { Mode, fitPage, fitPicture } from './stage-fit';

  type Props = { from: Source; to: Source; route: string; title: string; width?: number; scroll?: number };

  let { from, to, route, title, width, scroll = 0 }: Props = $props();

  const START_AT = 50;
  const END_AT = 100;
  const STEPS: Record<string, number> = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2, PageDown: -10, PageUp: 10, Home: -END_AT, End: END_AT };
  const HOLD_KEYS = new Set([' ', 'Enter']);
  const SETTLE_MS = 900;
  const LOAD_LIMIT_MS = 20_000;
  const FOLD = 0.8;
  const TAG_MIN_PX = 140;
  const ABOVE_CHANGE_PX = 120;
  const NOT_LOADED = 'This page did not load.';
  const NOTHING_CHANGED = 'Nothing changed that you can see here.';
  const DEVICES = [Size.Desktop, Size.Tablet, Size.Phone];
  const MODES = [
    { value: Mode.Slide, label: 'slider' },
    { value: Mode.Side, label: 'side by side' }
  ];

  type Found = { changed: number; firstAt: number | null };

  let mode = $state(lastMode());
  let device = $state<Size>(Size.Desktop);
  let deviceWidth = $state(untrack(() => width));
  let path = $state(untrack(() => route));
  let at = $state(START_AT);
  let holding = $state(false);
  let dragging = $state(false);
  let room = $state({ width: 0, height: 0 });
  let stage = $state<HTMLElement | null>(null);
  let sizes = $state([{ width: 0, height: 0 }, { width: 0, height: 0 }]);
  let loads = $state<Record<string, Load>>({});
  let found = $state<Found | null>(null);

  const sources = $derived([from, to]);
  const sides = $derived(sources.map((source): Side => RESOLVERS[source.kind].read(source.ref)));
  const names = $derived(sources.map((source) => RESOLVERS[source.kind].name(source.ref)));
  const addresses = $derived(sides.map((side) => (side.state === SideState.Live ? (side.box ? side.url : pageUrlOf(path, side.url)) : null)));
  const shown = $derived(sides.every((side, index) => side.state === SideState.Picture || (side.state === SideState.Live && loads[addresses[index]!] !== Load.Failed)));
  const anyLive = $derived(sides.some((side) => side.state === SideState.Live));
  const anyPage = $derived(sides.some((side) => side.state === SideState.Live && !side.box));
  const anyFrame = $derived(sides.some((side) => side.state === SideState.Live && Boolean(side.box)));
  const samePages = $derived(!anyFrame);
  const layout = $derived(shown ? mode : Mode.Side);
  const shownAt = $derived(holding ? END_AT : at);
  const pageWidth = $derived(deviceWidth ?? SIZES[device].width!);
  const picture = $derived({ width: Math.max(1, ...sizes.map((size) => size.width)), height: Math.max(1, ...sizes.map((size) => size.height)) });
  const frameBox = $derived({ width: Math.max(1, ...sides.map((side) => (side.state === SideState.Live && side.box ? side.box.width : 0))), height: Math.max(1, ...sides.map((side) => (side.state === SideState.Live && side.box ? side.box.height : 0))) });
  const fit = $derived(!anyPage && anyFrame ? fitPicture(layout, room, frameBox) : !anyLive && sides.some((side) => side.state === SideState.Picture) ? fitPicture(layout, room, picture) : fitPage(layout, room, pageWidth));
  const sameWord = $derived(sides.every((side) => side.state === SideState.Missing && side.line === (sides[0] as { line: string }).line) ? (sides[0] as { line: string }).line : null);
  const ready = $derived(shown && sides.every((side, index) => side.state === SideState.Picture || loads[addresses[index]!] === Load.Ready));
  const changeBelow = $derived(anyPage && found?.firstAt != null && found.firstAt > fit.height * FOLD ? found.firstAt : null);

  const frameAt = (index: number) => stage?.querySelector<HTMLIFrameElement>(`[data-pane="${index}"] iframe`) ?? undefined;

  const sync = frameSync({ frames: () => [frameAt(0), frameAt(1)], scroll: () => scroll, moved: (next) => samePages && (path = next) });

  function heard(event: MessageEvent) {
    sync.heard(event);
    const index = [0, 1].find((one) => frameAt(one)?.contentWindow === event.source);
    if (index !== undefined && event.source !== null && event.data?.type === BRIDGE_READY && addresses[index]) {
      loads[addresses[index]] = Load.Ready;
    }
  }

  const keyOf = (source: Source) => `${source.kind}:${source.ref}`;
  const sourceKey = $derived(sources.map(keyOf).join('|'));

  $effect(() => {
    void sourceKey;
    const opened = untrack(() => sources.map((source) => ({ ...source })));
    untrack(() => opened.forEach((source) => RESOLVERS[source.kind].start?.(source.ref)));

    return () => opened.forEach((source) => RESOLVERS[source.kind].stop?.(source.ref));
  });

  $effect(() => {
    const opened = addresses.filter((address) => address !== null);
    const timer = setTimeout(() => opened.filter((address) => loads[address] !== Load.Ready).forEach((address) => (loads[address] = Load.Failed)), LOAD_LIMIT_MS);

    return () => clearTimeout(timer);
  });

  async function rasterAt(index: number) {
    const side = sides[index];
    if (side.state === SideState.Picture) {
      return rasterOfPicture(side.src);
    }
    const frame = frameAt(index);
    const read = frame ? await rasterOfFrame(frame) : null;

    return read && 'raster' in read ? read.raster : null;
  }

  async function measure(): Promise<Found | null> {
    const [before, after] = [await rasterAt(0), await rasterAt(1)];
    const diff = before && after ? await diffOffThread(before, after) : null;

    return diff && { changed: diff.changed, firstAt: firstChangedRow(diff.overlay) };
  }

  $effect(() => {
    void [addresses.join('|'), sourceKey, pageWidth];
    found = null;
    if (!ready) {
      return;
    }
    let current = true;
    const timer = setTimeout(() => void untrack(measure).then((next) => current && (found = next)), SETTLE_MS);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  });

  const clamp = (value: number) => Math.max(0, Math.min(END_AT, value));

  function grab(event: PointerEvent) {
    dragging = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function drag(event: PointerEvent) {
    if (!dragging || !stage) {
      return;
    }
    const left = stage.getBoundingClientRect().left + fit.lefts[0];
    at = clamp(((event.clientX - left) / (fit.width * fit.scale)) * END_AT);
  }

  function step(event: KeyboardEvent) {
    const by = STEPS[event.key];
    if (by === undefined) {
      return;
    }
    event.preventDefault();
    at = clamp(at + by);
  }

  function holdKey(event: KeyboardEvent) {
    if (!HOLD_KEYS.has(event.key)) {
      return;
    }
    event.preventDefault();
    holding = event.type === 'keydown';
  }

  const pickMode = (next: Mode) => (keepMode(next), (mode = next));

  const pickDevice = (next: Size) => ((device = next), (deviceWidth = undefined));

  function focusFromTitle(line: HTMLElement) {
    if (document.activeElement?.id === TITLE_ID) {
      line.focus({ preventScroll: true });
    }
  }
</script>

<svelte:window onmessage={heard} />

<div class="view" data-testid="before-after-stage">
  <div class="bar">
    <Segmented label="How to compare" options={MODES} value={mode} onpick={pickMode} testid="before-after-mode" />
    {#if anyPage}<Segmented label="Page width" options={DEVICES.map((value) => ({ value, label: SIZES[value].label.toLowerCase() }))} value={deviceWidth === undefined ? device : Size.Custom} onpick={pickDevice} testid="before-after-width" />{/if}
    {#if layout === Mode.Slide}
      <button type="button" class="hold" class:on={holding} aria-pressed={holding} data-testid="before-after-hold" onpointerdown={() => (holding = true)} onpointerup={() => (holding = false)} onpointerleave={() => (holding = false)} onpointercancel={() => (holding = false)} onkeydown={holdKey} onkeyup={holdKey} onblur={() => (holding = false)}>hold to see before</button>
    {/if}
    <span class="note" role="status" data-testid="before-after-note">{found?.changed === 0 ? NOTHING_CHANGED : ''}</span>
    {#if changeBelow !== null}<button type="button" class="hold" data-testid="before-after-find" onclick={() => sync.scrollBoth(Math.max(0, changeBelow - ABOVE_CHANGE_PX))}>go to the change</button>{/if}
  </div>

  {#if !sameWord}
    <div class="tags">
      {#each names as name, index (index)}
        <span class="tag" class:end={layout === Mode.Slide && index === 1} style:left={layout === Mode.Slide && index === 1 ? undefined : `${fit.lefts[index]}px`} style:right={layout === Mode.Slide && index === 1 ? `${fit.lefts[0]}px` : undefined} style:max-width="{Math.max(TAG_MIN_PX, (fit.width * fit.scale) / (layout === Mode.Slide ? 2 : 1))}px" data-testid="before-after-tag"><b>{index === 0 ? 'before' : 'after'}</b> {name}</span>
      {/each}
    </div>
  {/if}

  <div class="stage" class:dragging bind:this={stage} bind:clientWidth={room.width} bind:clientHeight={room.height} data-layout={layout}>
    {#if sameWord}
      <p class="word" data-testid="before-after-word">{sameWord}</p>
    {:else}
      {#each sides as side, index (index)}
        {@const address = addresses[index]}
        {@const load = address ? (loads[address] ?? Load.Loading) : Load.Ready}
        <div
          class="pane"
          role="group"
          aria-label="{index === 0 ? 'Before' : 'After'}: {names[index]}"
          data-pane={index}
          data-testid="before-after-pane"
          data-state={side.state}
          data-load={load}
          style:left="{fit.lefts[index]}px"
          style:top="{fit.top}px"
          style:width="{fit.width}px"
          style:height="{fit.height}px"
          style:transform="scale({fit.scale})"
          style:clip-path={layout === Mode.Slide && index === 0 ? `inset(0 ${END_AT - shownAt}% 0 0)` : undefined}
        >
          {#if side.state === SideState.Live}
            {#if load !== Load.Failed}<iframe {...canvasFrame} title="{title}, {names[index]}" src={address}></iframe>{/if}
          {:else if side.state === SideState.Picture}
            <img class:page={anyLive} src={side.src} alt="{title}, {names[index]}" bind:naturalWidth={sizes[index].width} bind:naturalHeight={sizes[index].height} />
          {/if}
        </div>
        {#if side.state === SideState.Waiting || side.state === SideState.Missing || load !== Load.Ready}
          <p class="word over" class:failed={side.state === SideState.Missing || load === Load.Failed} style:left="{fit.lefts[index]}px" style:width="{fit.width * fit.scale}px" role="status" data-testid="before-after-word">
            {side.state === SideState.Waiting || side.state === SideState.Missing ? side.line : load === Load.Failed ? NOT_LOADED : 'Loading the page…'}
          </p>
        {/if}
      {/each}
      {#if layout === Mode.Slide}
        <div
          class="line"
          role="slider"
          tabindex="0"
          aria-label="Wipe between before and after"
          aria-valuemin="0"
          aria-valuemax={END_AT}
          aria-valuenow={Math.round(shownAt)}
          aria-valuetext="{Math.round(shownAt)}% before"
          style:left="{fit.lefts[0] + (fit.width * fit.scale * shownAt) / END_AT}px"
          data-testid="before-after-line"
          use:focusFromTitle
          onpointerdown={grab}
          onpointermove={drag}
          onpointerup={() => (dragging = false)}
          onpointercancel={() => (dragging = false)}
          onkeydown={step}
        ><span class="knob" aria-hidden="true"><ChevronsLeftRight size={18} /></span></div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .view {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--sh-pad);
    min-width: 0;
    min-height: 0;
  }

  .bar {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    gap: var(--sh-gap);
    align-items: center;
    font-size: var(--sh-text);
    --seg-h: var(--sh-h32);
    --seg-text: var(--sh-text);
    --seg-r: 999px;
    --seg-pad: 12px;
  }

  .bar :global(.segmented),
  .bar :global(.segmented button) {
    flex: none;
  }

  .hold {
    height: var(--sh-h32);
    padding: 0 var(--sh-row-pad);
    border: 0;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
    user-select: none;
    touch-action: none;
  }

  .hold.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
  }

  .hold:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }

  .note {
    color: var(--ui-text-2);
  }

  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    border-radius: var(--sh-r-row-l);
    background: var(--ui-input);
  }

  .pane {
    position: absolute;
    overflow: hidden;
    transform-origin: 0 0;
  }

  .pane[data-pane='0'] {
    z-index: 1;
  }

  .pane[data-state='live'][data-load='ready'] {
    background: #fff;
  }

  .pane:not([data-load='ready']) iframe {
    opacity: 0;
  }

  iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
  }

  .dragging iframe {
    pointer-events: none;
  }

  img {
    display: block;
    max-width: none;
  }

  img.page {
    width: 100%;
  }

  .word {
    position: absolute;
    top: 50%;
    right: 0;
    left: 0;
    z-index: 2;
    margin: 0;
    padding: 0 var(--sh-pad-l);
    color: var(--ui-text-2);
    font-size: var(--sh-text);
    text-align: center;
    transform: translateY(-50%);
  }

  .over {
    right: auto;
    box-sizing: border-box;
  }

  .tags {
    position: relative;
    flex: none;
    height: 20px;
    margin-bottom: calc(var(--sh-gap) - var(--sh-pad));
    color: var(--ui-text-2);
    font-size: var(--sh-small);
  }

  .tag {
    position: absolute;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag b {
    color: var(--ui-text);
    font-weight: 600;
  }

  .line {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 4;
    width: 2px;
    margin-left: -1px;
    background: var(--sh-warm);
    outline: none;
    cursor: ew-resize;
    touch-action: none;
  }

  .line::before {
    content: '';
    position: absolute;
    inset: 0 -14px;
  }

  .knob {
    position: absolute;
    top: 50%;
    left: 50%;
    display: grid;
    width: 32px;
    height: 32px;
    border: 3px solid #fff;
    border-radius: 50%;
    background: var(--sh-warm);
    color: #fff;
    place-items: center;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.35);
    transform: translate(-50%, -50%);
  }

  .line:focus-visible .knob {
    outline: 3px solid var(--ui-accent);
    outline-offset: 2px;
  }
</style>
