<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate, replaceState } from '$app/navigation';
  import './deck.css';
  import './reflow.css';
  import { PITCH_PDF_PATH, SLIDE_HEIGHT, SLIDE_WIDTH, Layout, Swipe, clampSlide, fitScale, hashOfSlide, layoutOf, slideFromHash, swipeOf } from './pitch';
  import { PITCH_SLIDES } from './slides';

  const NEXT_KEYS = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'];
  const PREV_KEYS = ['ArrowLeft', 'ArrowUp', 'PageUp'];
  const NEXT_KEYS_REFLOW = ['ArrowRight', 'Enter'];
  const PREV_KEYS_REFLOW = ['ArrowLeft'];
  const PREV_ZONE = 0.3;
  const REFLOW_GUTTER = 44;

  let index = $state(0);
  let width = $state(1440);
  let height = $state(900);
  let ready = $state(false);
  let touchStart = { x: 0, y: 0 };

  const count = PITCH_SLIDES.length;
  const scale = $derived(fitScale(width, height));
  const layout = $derived(layoutOf(width, height));
  let viewer: HTMLDivElement;

  const go = (to: number) => {
    index = clampSlide(to, count);
    viewer?.scrollTo(0, 0);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) {
      return;
    }

    if ((layout === Layout.Reflow ? NEXT_KEYS_REFLOW : NEXT_KEYS).includes(e.key)) {
      e.preventDefault();
      go(index + 1);
    }

    if ((layout === Layout.Reflow ? PREV_KEYS_REFLOW : PREV_KEYS).includes(e.key)) {
      e.preventDefault();
      go(index - 1);
    }

    if (e.key === 'Home') {
      go(0);
    }

    if (e.key === 'End') {
      go(count - 1);
    }
  };

  const onClick = (e: MouseEvent) => {
    if (layout === Layout.Reflow) {
      return;
    }

    go(e.clientX < width * PREV_ZONE ? index - 1 : index + 1);
  };

  const onTouchStart = (e: TouchEvent) => {
    touchStart = { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
  };

  const onTouchEnd = (e: TouchEvent) => {
    const swipe = swipeOf(e.changedTouches[0].clientX - touchStart.x, e.changedTouches[0].clientY - touchStart.y);

    if (swipe === Swipe.Next) {
      go(index + 1);
    }

    if (swipe === Swipe.Prev) {
      go(index - 1);
    }
  };

  const syncFromHash = () => {
    index = slideFromHash(location.hash, count);
  };

  onMount(syncFromHash);

  afterNavigate(() => {
    ready = true;
  });

  $effect(() => {
    if (!ready) {
      return;
    }

    replaceState(location.pathname + hashOfSlide(index), {});
  });
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} onkeydown={onKey} onhashchange={syncFromHash} />

<svelte:head>
  <title>Feega pitch</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div bind:this={viewer} class="pitch viewer" class:reflow={layout === Layout.Reflow} role="presentation" style={layout === Layout.Reflow ? `--avail:${width - REFLOW_GUTTER}` : ''} onclick={onClick} ontouchstart={onTouchStart} ontouchend={onTouchEnd}>
  <div class="stage" style={layout === Layout.Scaled ? `width:${SLIDE_WIDTH}px;height:${SLIDE_HEIGHT}px;transform:translate(-50%,-50%) scale(${scale})` : ''}>
    {@html PITCH_SLIDES[index]}
  </div>
</div>

<a class="pdf" href={PITCH_PDF_PATH} download data-sveltekit-reload>pdf</a>
<nav class="counter" aria-label="Slides">
  <button type="button" class="step" aria-label="Previous slide" disabled={index === 0} onclick={() => go(index - 1)}>‹</button>
  <span aria-live="polite">{index + 1} / {count}</span>
  <button type="button" class="step" aria-label="Next slide" disabled={index === count - 1} onclick={() => go(index + 1)}>›</button>
</nav>

<style>
  .viewer {
    position: fixed;
    inset: 0;
    background: #000;
    overflow: hidden;
    touch-action: pan-y;
    user-select: none;
    cursor: pointer;
  }

  .stage {
    position: absolute;
    left: 50%;
    top: 50%;
    transform-origin: center;
    overflow: hidden;
  }

  .pdf,
  .counter {
    position: fixed;
    margin: 0;
    font-family: 'BDO Grotesk', Arial, sans-serif;
    font-size: 14px;
    letter-spacing: -0.01em;
    color: #fff;
    mix-blend-mode: difference;
    opacity: 0.7;
  }

  .pdf {
    top: 14px;
    right: 18px;
    text-decoration: none;
  }

  .pdf:hover {
    opacity: 1;
  }

  .counter {
    bottom: 4px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .step {
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 26px;
    line-height: 1;
    cursor: pointer;
  }

  .step:disabled {
    opacity: 0.25;
    cursor: default;
  }

  @media print {
    .counter,
    .pdf {
      display: none;
    }
  }
</style>
