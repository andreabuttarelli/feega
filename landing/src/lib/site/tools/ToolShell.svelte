<script lang="ts">
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();
</script>

<div class="raised">
  <main class="page site-wide">
    {@render children()}
  </main>
</div>

<style>
  .raised {
    background: var(--site-raised);
  }

  .page {
    padding: 140px 12px var(--site-section);
    color: var(--site-ink);
    font-size: 16px;
    line-height: 1.45;
  }

  .page :global(a) {
    color: inherit;
  }

  .page :global(.eyebrow) {
    margin: 0 0 16px;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    color: #ff7a33;
  }

  .page :global(h1) {
    margin: 0;
    max-width: 16ch;
    font-size: 56px;
    font-weight: 600;
    line-height: 0.98;
    letter-spacing: -0.05em;
  }

  .page :global(h2) {
    margin: 0 0 12px;
    font-size: 32px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.045em;
  }

  .page :global(h3) {
    margin: 0 0 8px;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .page :global(.lead) {
    max-width: 640px;
    margin: 24px 0 28px;
    font-size: 20px;
    line-height: 1.35;
    opacity: 0.8;
  }

  .page :global(.block) {
    margin-top: 96px;
  }

  .page :global(.primary),
  .page :global(.ghost) {
    display: inline-flex;
    align-items: center;
    height: 44px;
    padding: 0 20px;
    border: 0;
    border-radius: 999px;
    font: inherit;
    letter-spacing: -0.02em;
    text-decoration: none;
    cursor: pointer;
  }

  .page :global(.primary) {
    background: #ff5100;
    color: #fff;
  }

  .page :global(.ghost) {
    background: transparent;
    border: 1px solid #2f6bff;
    color: #b6cbff;
  }

  @media (min-width: 810px) {
    .page {
      padding: 160px 0 var(--site-section);
    }

    .page :global(h1) {
      font-size: 84px;
    }
  }
</style>
