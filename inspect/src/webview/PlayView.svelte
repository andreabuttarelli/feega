<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import Maximize from '@lucide/svelte/icons/maximize';
  import { onDestroy, onMount } from 'svelte';
  import { browseHistory } from './history';
  import { PlayMove, pathOf, playNav, withPath } from './play-nav.svelte';
  import { KEY } from '../messages';

  type Props = { src: string; title: string; width: number; onexit: () => void };

  let { src, title, width, onexit }: Props = $props();

  const history = browseHistory();
  let current = $state(src);
  let reloads = $state(0);
  let seenCommand = playNav.command?.n ?? 0;

  const publish = () => {
    playNav.route = pathOf(current);
    playNav.canBack = history.canBack();
    playNav.canForward = history.canForward();
  };

  const MOVES: Record<PlayMove, (path: string) => string | null> = {
    [PlayMove.Back]: () => history.back(),
    [PlayMove.Forward]: () => history.forward(),
    [PlayMove.Reload]: () => history.current(),
    [PlayMove.Go]: (path) => (history.visited(path), path)
  };

  onMount(() => {
    history.visited(pathOf(src));
    playNav.active = true;
    publish();

    return () => (playNav.active = false);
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
    command.move === PlayMove.Reload && reloads++;
    publish();
  });

  let stage = $state({ w: 0, h: 0 });
  let root = $state<HTMLElement>();
  let full = $state(false);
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
    wake();
    void root?.requestFullscreen?.().catch(() => undefined);
  }

  function leaveFull() {
    full = false;
    clearTimeout(idleTimer);
    document.fullscreenElement && void document.exitFullscreen().catch(() => undefined);
  }

  const synced = () => !document.fullscreenElement && full && root && (full = false);
  onDestroy(() => (clearTimeout(idleTimer), document.fullscreenElement === root && void document.exitFullscreen().catch(() => undefined)));
  const scale = $derived(stage.w > 0 ? Math.min(1, stage.w / width) : 1);
</script>

<svelte:document onfullscreenchange={synced} />
<svelte:window onmessage={(e) => full && e.data?.type === KEY && e.data.code === 'Escape' && leaveFull()} />

<div class="play" class:full bind:this={root} data-testid="play-view" data-full={full} onpointermove={() => full && wake()} bind:clientWidth={stage.w} bind:clientHeight={stage.h}>
  <div class="device" style={`width:${width * scale}px;height:${stage.h}px`}>
    {#key reloads}<iframe src={current} {title} data-testid="play-frame" style={`width:${width}px;height:${stage.h / scale}px;transform:scale(${scale})`}></iframe>{/key}
  </div>
  {#if full}
    <div class="corner" role="presentation" onpointermove={wake}></div>
    <button type="button" class="close-full" class:idle data-testid="play-full-exit" aria-label="Exit full screen" title="Exit full screen (Esc)" onfocus={wake} onclick={leaveFull}><X size={16} strokeWidth={1.5} /></button>
  {:else}
    <div class="actions">
      <button type="button" class="exit" data-testid="play-full" title="Full screen" onclick={enterFull}><Maximize size={14} strokeWidth={1.5} />Full screen</button>
      <button type="button" class="exit" data-testid="play-exit" title="Back to editing (Esc)" onclick={onexit}><X size={14} strokeWidth={1.5} />Back to edit</button>
    </div>
  {/if}
</div>

<style>
  .play {
    position: fixed;
    inset: var(--top-row, 40px) 0 0 0;
    z-index: 60;
    display: flex;
    justify-content: center;
    background: var(--ui-backdrop);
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

  .actions {
    position: absolute;
    top: 12px;
    right: 12px;
    display: flex;
    gap: 8px;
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
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 12%, transparent), 0 4px 16px color-mix(in srgb, #000 30%, transparent);
    cursor: pointer;
  }
</style>
