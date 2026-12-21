<script lang="ts">
  import { onMount, type Component } from 'svelte';
  import HeroTitle from '../../home/HeroTitle.svelte';
  import InstallCta from '../../InstallCta.svelte';
  import { EDITOR_ICONS } from '../../editor-icons';
  import PixelCover from './PixelCover.svelte';
  import Scaled from './Scaled.svelte';
  import { Fit } from './fit';
  import PlatformIcons from './PlatformIcons.svelte';
  import { EDITOR_CLASS, EDITOR_CSS } from './editor-theme';
  import { LOOP_MS, STILL_FRAME, frameAt, type Frame } from './timeline';

  const LEAD = 'design your app visually in code, map every user and agent flow, and let proactive agents handle the rest.';
  const EDITOR = { width: 1100, height: 688 };

  let frame = $state<Frame>(frameAt(0));
  let Editor = $state<Component<{ frame: Frame }>>();
  let band: HTMLElement;

  onMount(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let visible = true;
    let raf = 0;
    let origin = performance.now();
    let pausedAt = 0;

    void import('./Editor.svelte').then((m) => (Editor = m.default));

    if (reduced) {
      frame = STILL_FRAME;
      return;
    }

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      frame = frameAt(((now - origin) % LOOP_MS) / LOOP_MS);
    };

    const watch = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === visible) {
        return;
      }

      visible = entry.isIntersecting;

      if (!visible) {
        cancelAnimationFrame(raf);
        pausedAt = performance.now();
        return;
      }

      origin += performance.now() - pausedAt;
      raf = requestAnimationFrame(tick);
    });

    watch.observe(band);
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
    };
  });
</script>

<svelte:head>{@html `<style data-feega-editor-css>${EDITOR_CSS}</style>`}</svelte:head>

<section class="hero-band" id="hero" bind:this={band} aria-label="feega">
  <div class="panel left">
    <img class="icon" src="/site/apple-touch-icon.png" alt="Feega" width="56" height="56" />

    <h1 data-agent-id="hero-title"><HeroTitle /></h1>

    <p class="lead" data-agent-id="hero-lead">{LEAD}</p>

    <InstallCta id="hero-install" place="hero" />

    <div class="platforms"><PlatformIcons vscode={EDITOR_ICONS['VS Code']} /></div>
  </div>

  <div class="panel art" data-hides-ask-ai>
    <PixelCover />
    <div class="window {EDITOR_CLASS}">
      <div class="titlebar" aria-hidden="true"><i class="r"></i><i class="y"></i><i class="g"></i></div>
      <div class="content">
        {#if Editor}
          <Scaled width={EDITOR.width} height={EDITOR.height} fit={Fit.Width}><Editor {frame} /></Scaled>
        {/if}
      </div>
    </div>
  </div>
</section>

<style>
  .hero-band {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
    width: 100%;
    padding: 88px 10px 12px;
    box-sizing: border-box;
    background: #000;
    font-family: var(--sx-font);
  }

  .panel {
    position: relative;
    border-radius: 16px;
    background: #111;
  }

  .left {
    z-index: 2;
    overflow: visible;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 24px;
    padding: 52px 26px;
    background: #111;
    color: var(--site-ink);
    text-align: left;
  }

  .icon {
    border-radius: 14px;
    box-shadow: 0 0 0 1px rgba(240, 238, 233, 0.14), 0 10px 28px rgba(0, 0, 0, 0.45);
  }

  h1 {
    margin: 0;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    letter-spacing: -0.04em;
    line-height: 1.04;
  }

  .hero-band h1 :global(.line) {
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    font-size: clamp(34px, 10vw, 46px);
    white-space: normal;
  }

  .hero-band h1 :global(.quiet) {
    color: color-mix(in srgb, var(--site-ink) 54%, transparent);
  }

  .lead {
    margin: 0;
    max-width: 36ch;
    font-size: 16px;
    line-height: 1.5;
    letter-spacing: -0.015em;
    color: color-mix(in srgb, var(--site-ink) 68%, transparent);
  }

  .left :global(.install) {
    align-items: flex-start;
    margin-top: 2px;
  }

  .left :global(.buttons) {
    justify-content: flex-start;
  }

  .platforms {
    margin-top: 2px;
    color: color-mix(in srgb, var(--site-ink) 52%, transparent);
  }

  .art {
    overflow: hidden;
    aspect-ratio: 4 / 3;
  }

  .window {
    position: absolute;
    top: 50%;
    left: 6%;
    width: 112%;
    overflow: hidden;
    border-radius: 12px;
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.16), 0 32px 84px rgba(0, 0, 0, 0.68);
    transform: translateY(-50%);
  }

  .titlebar {
    display: flex;
    flex: none;
    gap: 6px;
    align-items: center;
    height: 24px;
    padding: 0 11px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    background: var(--ui-menu);
  }

  .titlebar i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }

  .r {
    background: #ff5f57;
  }

  .y {
    background: #febc2e;
  }

  .g {
    background: #28c840;
  }

  .content {
    position: relative;
    aspect-ratio: 16 / 10;
  }

  @media (max-width: 719px) {
    .panel {
      background: #1a1a1a;
    }

    .left {
      background: #1a1a1a;
    }
  }

  @media (max-width: 1099px) {
    .window {
      top: 16%;
      left: 10%;
      width: 100%;
      transform: none;
      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.16);
    }

    .titlebar {
      gap: 3px;
      height: 14px;
      padding: 0 6px;
    }

    .titlebar i {
      width: 5px;
      height: 5px;
    }
  }

  @media (min-width: 1100px) {
    .hero-band {
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      height: clamp(720px, 94svh, 880px);
      padding: 100px 12px 12px;
    }

    .left {
      padding: 52px 64px;
    }

    .hero-band h1 :global(.line) {
      font-size: clamp(36px, 3.4vw, 52px);
    }

    .lead {
      font-size: 17.5px;
      max-width: 56ch;
      text-wrap: balance;
    }

    .art {
      aspect-ratio: auto;
    }

    .window {
      left: 50%;
      width: 90%;
      border-radius: 14px;
      transform: translate(-50%, -50%);
    }

    .titlebar {
      gap: 7px;
      height: 28px;
      padding: 0 12px;
    }

    .titlebar i {
      width: 10px;
      height: 10px;
    }
  }
</style>
