<script lang="ts">
  import type { Snippet } from 'svelte';

  export type Span = 'two' | 'three' | 'four' | 'full';

  type PhoneSize = { width: number; height: number };

  let { title, copy, span = 'three', phone, children }: { title: string; copy: string; span?: Span; phone: PhoneSize; children: Snippet } = $props();

  let visualWidth = $state(0);
</script>

<article class="cell {span}">
  <header>
    <h3>{title}</h3>
    <p>{copy}</p>
  </header>
  <div class="visual" bind:clientWidth={visualWidth} style:--scale={visualWidth / phone.width} style:--pw={phone.width} style:--ph={phone.height}>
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
    .cell {
      grid-template-rows: auto auto;
      background: #1a1a1a;
    }

    .visual {
      display: block;
      aspect-ratio: var(--pw) / var(--ph);
    }

    .scaler {
      display: grid;
      align-items: stretch;
      width: calc(var(--pw) * 1px);
      height: calc(var(--ph) * 1px);
      transform: scale(var(--scale));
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
