<script lang="ts">
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();
</script>

<svelte:head>
  <link rel="preload" href="/site/fonts/instrument-serif-latin.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

<main class="page">
  {@render children()}
</main>

<style>
  .page {
    max-width: var(--site-max);
    margin: 0 auto;
    padding: 180px 20px var(--site-section);
    color: var(--site-ink);
    font-size: 16px;
    line-height: 1.6;
  }

  .page :global(a) {
    color: inherit;
  }

  .page :global(.hero) {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .page :global(h1.site-display) {
    margin: 0;
    font-size: clamp(56px, 18vw, 84px);
    line-height: 0.95;
    text-wrap: balance;
  }

  .page :global(h2.site-display) {
    margin: 0 0 14px;
    font-size: clamp(40px, 10vw, 56px);
    line-height: 0.95;
  }

  .page :global(.lead) {
    max-width: 640px;
    margin: 22px 0 0;
    line-height: 1.9;
    color: rgb(255 255 255 / 0.8);
  }

  .page :global(.fine) {
    margin: 16px 0 0;
    font-size: 14px;
    color: rgb(255 255 255 / 0.55);
  }

  .page :global(.block) {
    margin-top: 112px;
  }

  .page :global(.box) {
    position: relative;
    width: 100%;
    margin-top: 64px;
    overflow: hidden;
    border-radius: 20px;
    background: #0d0d0d;
  }

  .page :global(.primary),
  .page :global(.ghost) {
    display: inline-flex;
    align-items: center;
    height: 48px;
    padding: 0 24px;
    border: 0;
    border-radius: 999px;
    font: inherit;
    letter-spacing: -0.02em;
    text-decoration: none;
    cursor: pointer;
  }

  .page :global(.primary) {
    background: #fff;
    color: #000;
  }

  .page :global(.ghost) {
    background: rgb(255 255 255 / 0.1);
    color: #fff;
  }

  .page :global(.ghost:hover) {
    background: rgb(255 255 255 / 0.18);
  }

  @media (min-width: 810px) {
    .page {
      padding: 150px 24px var(--site-section);
    }

    .page :global(h1.site-display) {
      font-size: 80px;
      line-height: 64px;
    }

    .page :global(.lead) {
      font-size: 16px;
    }
  }
</style>
