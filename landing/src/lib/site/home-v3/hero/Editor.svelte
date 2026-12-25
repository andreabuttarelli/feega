<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Smartphone from '@lucide/svelte/icons/smartphone';
  import CanvasShell from '../../../../../../inspect/src/webview/CanvasShell.svelte';
  import { ZoomControls, fitView } from '../../../../../../inspect/src/webview/canvas-view';
  import { Freezing } from '../../../../../../inspect/src/webview/canvas-pool';
  import { SIZES, Size } from '../../../../../../inspect/src/webview/sizes';
  import AppShell from '../real/AppShell.svelte';
  import { PROJECT } from '../real/project';
  import ChatPane from './ChatPane.svelte';
  import { FRAMES_WIDE, ISSUE, SITE_BEFORE, boundsOf, startBoundsOf, type DemoFrame } from './demo';
  import { Channel, type Frame } from './timeline';

  let { frame }: { frame: Frame } = $props();

  const ZOOM_GAIN = 0.9;
  const FIXED_AT = 0.5;
  const ISSUE_AT = 0.5;
  const NOOP = () => undefined;
  const CHAT_PX = 320;

  const bounds = boundsOf(FRAMES_WIDE);
  const startBounds = startBoundsOf(FRAMES_WIDE);

  let root: HTMLElement;
  let canvas = $state<HTMLElement>();
  let shell = $state<ReturnType<typeof CanvasShell<DemoFrame>>>();
  let cta = { x: 240, y: 560 };
  let wasZoomed = false;

  const fixed = $derived(frame[Channel.Fix] >= FIXED_AT);

  const badgeOf = (f: DemoFrame): string | null => {
    if (f.key !== 'desktop' || frame[Channel.Issue] < ISSUE_AT) {
      return null;
    }

    return frame[Channel.Fix] >= FIXED_AT ? 'fixed' : ISSUE;
  };

  const labelOf = (f: DemoFrame): string => `${SIZES[f.size].label} ${f.width}×${f.height}`;

  const pages = (): HTMLIFrameElement[] => [...root.querySelectorAll('iframe')];

  const paint = (): void => {
    for (const page of pages()) {
      page.contentDocument?.documentElement?.toggleAttribute('data-fixed', fixed);
    }
  };

  const measure = (): void => {
    const rect = pages()[0]?.contentDocument?.querySelector('.cta')?.getBoundingClientRect();
    if (rect) {
      cta = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  };

  $effect(() => {
    fixed;
    paint();
  });

  $effect(() => {
    const zoom = frame[Channel.Zoom];
    if (!shell || !canvas) {
      return;
    }

    if (zoom < 0.002) {
      wasZoomed && untrack(() => shell?.fitStart());
      wasZoomed = false;
      return;
    }

    wasZoomed = true;
    const viewport = { w: canvas.clientWidth, h: canvas.clientHeight };
    const fit = fitView(startBounds, viewport);
    const centre = { x: startBounds.width / 2, y: startBounds.height / 2 };
    const aim = { x: centre.x + (cta.x - centre.x) * zoom, y: centre.y + (cta.y - centre.y) * zoom };
    untrack(() => shell?.track(aim, fit.scale * (1 + ZOOM_GAIN * zoom)));
  });

  onMount(() => {
    const loaded = () => (measure(), paint());
    root.addEventListener('load', loaded, true);

    return () => root.removeEventListener('load', loaded, true);
  });
</script>

{#snippet column()}
  <ChatPane {frame} project={PROJECT} />
{/snippet}

{#snippet deviceRow(f: DemoFrame)}
  {@const Icon = f.size === Size.Phone ? Smartphone : Monitor}
  <span class="device-name"><Icon size="1.1em" strokeWidth={1.5} /><span>{SIZES[f.size].label}</span><em>{f.width}×{f.height}</em>{#if badgeOf(f)}<em>{badgeOf(f)}</em>{/if}</span>
{/snippet}

{#snippet page()}
  <section class="view" bind:this={canvas}>
    <CanvasShell
      bind:this={shell}
      frames={FRAMES_WIDE}
      {bounds}
      {startBounds}
      label="Design"
      testid="hero-canvas"
      zoomControls={ZoomControls.Hidden}
      freezing={Freezing.Never}
      frameLabel={labelOf}
      titleRow={deviceRow}
      srcOf={() => `${SITE_BEFORE}/index.html`}
      hitOf={(f) => ({ label: labelOf(f), title: labelOf(f), enabled: false })}
      onopen={NOOP}
      onclose={NOOP}
    >
      {#snippet card(f)}<b>{labelOf(f)}</b>{/snippet}
    </CanvasShell>
  </section>
{/snippet}

<div class="editor" bind:this={root}>
  <AppShell {column} {page} tab="home" chatPx={CHAT_PX} />
</div>

<style>
  .editor {
    width: 100%;
    height: 100%;
  }

  .view {
    position: relative;
    min-width: 0;
    min-height: 0;
    --canvas-bg: var(--cl-stage);
    --canvas-dot: var(--ui-canvas-dot);
  }

  .view :global(.canvas) {
    position: absolute;
    inset: 0;
  }

  .device-name {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
    min-width: 0;
  }

  .device-name em {
    flex: none;
    color: var(--ui-text-3);
    font-style: normal;
    opacity: 0.7;
  }
</style>
