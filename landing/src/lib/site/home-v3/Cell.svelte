<script lang="ts">
  import type { Snippet } from 'svelte';

  export type Span = 'two' | 'three' | 'four' | 'full';

  const PHONE_VISUAL_WIDTH = 560;
  const PHONE_VISUAL_HEIGHT = 360;

  let visualWidth = $state(PHONE_VISUAL_WIDTH);

  let { title, copy, span = 'three', children }: { title: string; copy: string; span?: Span; children: Snippet } = $props();
</script>

<article class="cell {span}">
  <header>
    <h3>{title}</h3>
    <p>{copy}</p>
  </header>
  <div class="visual" bind:clientWidth={visualWidth} style:--phone-scale={visualWidth / PHONE_VISUAL_WIDTH}>
    <div class="scaler">{@render children()}</div>
  </div>
</article>

<style>
  .cell {
    display: grid;
    grid-template-rows: auto minmax(220px, 1fr);
    gap: 18px;
    border-radius: 16px;
    background: var(--surface, #111);
    overflow: hidden;
  }

  header {
    display: grid;
    align-content: center;
    gap: 6px;
    padding: 22px 22px 0;
  }

  h3 {
    margin: 0;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    font-size: 22px;
    letter-spacing: -0.04em;
    line-height: 1.08;
    color: var(--site-ink);
  }

  p {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.45;
    letter-spacing: -0.01em;
    color: color-mix(in srgb, var(--site-ink) 65%, transparent);
  }

  .visual {
    position: relative;
    display: grid;
    align-items: stretch;
    min-height: 0;
    overflow: hidden;
  }

  @media (max-width: 899px) {
    .visual {
      display: block;
      aspect-ratio: 560 / 360;
    }

    .scaler {
      display: grid;
      align-items: stretch;
      width: 560px;
      height: 360px;
      transform: scale(var(--phone-scale));
      transform-origin: top left;
    }
  }

  @media (min-width: 900px) {
    .scaler {
      display: contents;
    }

    .cell {
      grid-template-rows: auto minmax(248px, 1fr);
      gap: 20px;
    }

    header {
      min-height: 82px;
      padding: 26px 26px 0;
    }

    h3 {
      font-size: 24px;
    }

    .two {
      grid-column: span 2;
    }

    .three {
      grid-column: span 3;
    }

    .four {
      grid-column: span 4;
    }

    .full {
      grid-column: 1 / -1;
    }
  }
</style>
