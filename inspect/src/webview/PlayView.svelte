<script lang="ts">
  import { PLAY_FRAME_NAME } from '../page-effects';
  import { desktopShell } from './host';
  import X from '@lucide/svelte/icons/x';
  import Maximize from '@lucide/svelte/icons/maximize';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import { onDestroy, onMount } from 'svelte';
  import { browseHistory } from './history';
  import { PlayMove, pathOf, playNav, sendPlay, withPath } from './play-nav.svelte';
  import DeviceBar from './DeviceBar.svelte';
  import PageAddress from './PageAddress.svelte';
  import { portal } from './portal';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import { playBar } from './play-bar.svelte';
  import { work } from './work-tabs.svelte';
  import { languageName } from './menu-rows';
  import { Immersion, stageOf } from './device-stage';
  import { Size, snapped } from './sizes';
  import { KEY } from '../messages';
  import { pageView } from './flow-devices.svelte';
  import AddToBoard from './AddToBoard.svelte';
  import { captureView } from './board-capture';
  import { stepOf } from './board-view';
  import { originOfFrame } from './canvas-shot';
  import { BRIDGE_READY, RECORD, STEP } from '../messages';
  import type { ViewStep } from '../../../packages/boards/src/view';

  type Props = { src: string; title: string; size: Size; width: number; onexit: () => void };

  let { src, title, size, width: framed, onexit }: Props = $props();

  let device = $state(size);
  let custom = $state<number | null>(size === Size.Custom ? (pageView.custom ?? framed) : null);
  let address = $state(pathOf(src));

  $effect(() => {
    address = playNav.route;
  });

  let full = $state(false);
  const area = $state({ top: 0, left: 0, right: 0, bottom: 0 });

  function measure() {
    const box = document.querySelector('.chat-stage')?.getBoundingClientRect();
    if (!box) {
      return;
    }
    area.top = box.top;
    area.left = box.left;
    area.right = window.innerWidth - box.right;
    area.bottom = window.innerHeight - box.bottom;
  }

  const WIDE_SETTLE_MS = 350;

  const placed = $derived(playBar.chat && !full ? work.wide ? 'inset:0;' : `top:${area.top}px;left:${area.left}px;right:${area.right}px;bottom:${area.bottom}px;border-radius:22px;overflow:hidden;` : '');

  onMount(measure);

  $effect(() => {
    void work.wide;
    const timer = setTimeout(measure, WIDE_SETTLE_MS);

    return () => clearTimeout(timer);
  });

  const history = browseHistory();
  let current = $state(src);
  let reloads = $state(0);
  let seenCommand = playNav.command?.n ?? 0;

  const publish = () => {
    playNav.route = pathOf(current);
    playNav.canBack = history.canBack();
    playNav.canForward = history.canForward();
  };

  let startRoute = $state(pathOf(src));
  let steps = $state<ViewStep[]>([]);
  let root = $state<HTMLElement>();
  const frameOf = () => root?.querySelector<HTMLIFrameElement>('[data-testid=play-frame]') ?? null;

  function record() {
    const frame = frameOf();
    const origin = frame && originOfFrame(frame);
    origin && frame.contentWindow?.postMessage({ type: RECORD, on: true }, origin);
  }

  function heard(event: MessageEvent) {
    if (event.source !== frameOf()?.contentWindow) {
      return;
    }
    event.data?.type === BRIDGE_READY && record();
    event.data?.type === STEP && steps.push(stepOf(event.data.step));
  }

  const restart = (path: string) => ((startRoute = pathOf(path)), (steps = []));

  const MOVES: Record<PlayMove, (path: string) => string | null> = {
    [PlayMove.Back]: () => history.back(),
    [PlayMove.Forward]: () => history.forward(),
    [PlayMove.Reload]: () => history.current(),
    [PlayMove.Go]: (path) => (history.visited(path), path)
  };

  onMount(() => {
    history.visited(pathOf(src));
    playNav.active = true;
    desktopShell?.playing?.(true);
    publish();

    return () => {
      playNav.active = false;
      desktopShell?.playing?.(false);
    };
  });

  $effect(() => {
    const command = playNav.command;
    if (!command || command.n === seenCommand) {
      return;
    }
    seenCommand = command.n;
    const target = MOVES[command.move](command.path);
    if (target === null) {
      return;
    }
    current = withPath(src, target);
    restart(current);
    command.move === PlayMove.Reload && reloads++;
    publish();
  });

  let stage = $state({ w: 0, h: 0 });
  const shellFull = desktopShell?.desk?.shell === 'tauri';
  let idle = $state(false);
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const IDLE_MS = 2000;

  function wake() {
    idle = false;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => (idle = true), IDLE_MS);
  }

  function enterFull() {
    full = true;
    desktopShell?.immersive?.(true);
    wake();
    !shellFull && void root?.requestFullscreen?.().catch(() => undefined);
  }

  function leaveFull() {
    full = false;
    desktopShell?.immersive?.(false);
    clearTimeout(idleTimer);
    document.fullscreenElement && void document.exitFullscreen().catch(() => undefined);
  }

  const synced = () => !shellFull && !document.fullscreenElement && full && root && leaveFull();
  onDestroy(() => (clearTimeout(idleTimer), full && desktopShell?.immersive?.(false), document.fullscreenElement === root && void document.exitFullscreen().catch(() => undefined)));
  const box = $derived(stageOf(device, custom, stage, full ? Immersion.On : Immersion.Off));
  const width = $derived(box.width);
  const scale = $derived(box.scale);
  const fit = $derived(box.fit);

  function pickWidth(next: number) {
    custom = snapped(next);
    device = Size.Custom;
    pageView.custom = custom;
    pageView.device = device;
  }
</script>

<svelte:document onfullscreenchange={synced} />
<svelte:window onresize={measure} onmessage={(e) => (heard(e), full && e.data?.type === KEY && e.data.code === 'Escape' && leaveFull())} />

<div class="play" use:portal class:full class:placed={playBar.chat && !full} style={placed} bind:this={root} data-testid="play-view" data-full={full} onpointermove={() => full && wake()}>
  {#if !full}
    <header class="bar" data-testid="play-bar">
      <button type="button" class="icon" title="Back (⌘[)" aria-label="Back" disabled={!playNav.canBack} onclick={() => sendPlay(PlayMove.Back)}><ArrowLeft size={15} /></button>
      <button type="button" class="icon" title="Forward (⌘])" aria-label="Forward" disabled={!playNav.canForward} onclick={() => sendPlay(PlayMove.Forward)}><ArrowRight size={15} /></button>
      <button type="button" class="icon" title="Reload (⌘R)" aria-label="Reload" onclick={() => sendPlay(PlayMove.Reload)}><RotateCw size={14} /></button>
      {#if playBar.chat}<span class="grow"></span>{/if}
      <form class="address" class:hidden={playBar.chat} onsubmit={(e) => (e.preventDefault(), sendPlay(PlayMove.Go, address))}>
        <PageAddress bar={null} bind:address path={playNav.route} onopen={(path) => sendPlay(PlayMove.Go, path)} onadd={() => undefined} />
      </form>
      <DeviceBar size={device} {fit} onsize={(next) => ((device = next), (pageView.device = next))} onwidth={pickWidth} />
      {#if playBar.locales.length > 1}<select class="lang" aria-label="Language" data-testid="play-language" value={playBar.active ?? ''} onchange={(event) => playBar.pick(event.currentTarget.value)}>{#each playBar.locales as code (code)}<option value={code}>{languageName(code)}</option>{/each}</select>{/if}
      {#if playBar.chat}<button type="button" class="icon" title="Open in a browser" aria-label="Open in a browser" data-testid="play-browser" onclick={playBar.browser}><ExternalLink size={14} /></button>{:else}<AddToBoard capture={() => captureView({ route: startRoute, device, custom, steps: [...steps], frame: frameOf() })} testid="play-add-to-board" />{/if}
      <button type="button" class="exit" data-testid="play-full" title="Full screen" onclick={enterFull}><Maximize size={14} strokeWidth={1.5} />Full screen</button>
      <button type="button" class="exit" data-testid="play-exit" title="Back to editing (Esc)" onclick={onexit}><X size={14} strokeWidth={1.5} />{playBar.chat ? 'Stop' : 'Back to edit'}</button>
    </header>
  {/if}
  <div class="stage" bind:clientWidth={stage.w} bind:clientHeight={stage.h}>
    <div class="device" style={`width:${width * scale}px;height:${stage.h}px`}>
      {#key reloads}<iframe name={PLAY_FRAME_NAME} src={current} {title} data-testid="play-frame" style={`width:${width}px;height:${stage.h / scale}px;transform:scale(${scale})`}></iframe>{/key}
    </div>
  </div>
  {#if full}
    <div class="corner" role="presentation" onpointermove={wake}></div>
    <button type="button" class="close-full" class:idle data-testid="play-full-exit" aria-label="Exit full screen" title="Exit full screen (Esc)" onfocus={wake} onclick={leaveFull}><X size={16} strokeWidth={1.5} /></button>
  {/if}
</div>

<style>
  .play {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    flex-direction: column;
    background: var(--ui-backdrop);
  }

  .bar {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--ui-space-2);
    height: var(--ui-header-h);
    padding: 0 var(--ui-space-3);
    background: var(--ui-panel);
    border-bottom: 1px solid var(--ui-divider);
  }

  .address {
    display: flex;
    flex: 1 1 360px;
    align-items: center;
    min-width: 96px;
    height: var(--topbar-control-h);
    padding: 0 var(--ui-space-2);
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover:not(:disabled) {
    color: var(--ui-text);
  }

  .icon:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .stage {
    display: flex;
    flex: 1;
    justify-content: center;
    min-height: 0;
  }

  .device {
    position: relative;
    overflow: hidden;
    background: #fff;
  }

  iframe {
    display: block;
    border: 0;
    background: #fff;
    transform-origin: 0 0;
  }

  .play.full {
    inset: 0;
    z-index: 100;
  }

  .corner {
    position: absolute;
    top: 0;
    right: 0;
    width: 140px;
    height: 90px;
  }

  .close-full {
    position: absolute;
    top: 14px;
    right: 14px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 12%, transparent), 0 4px 16px color-mix(in srgb, #000 30%, transparent);
    cursor: pointer;
    transition: opacity var(--ui-dur-fast);
  }

  .close-full.idle {
    opacity: 0;
  }

  .close-full:hover,
  .close-full:focus-visible {
    opacity: 1;
  }

  .exit {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .exit:hover {
    background: var(--ui-input);
  }

  .placed {
    position: fixed;
    inset: auto;
    background: #161616;
  }

  .hidden {
    display: none;
  }

  .grow {
    flex: 1;
  }

  .lang {
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: 14px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 13px;
  }
</style>
