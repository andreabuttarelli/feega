<script lang="ts">
  import type { Snippet } from 'svelte';

  let { heading, lead, children }: { heading: string; lead?: string; children?: Snippet } = $props();
</script>

<section class="block">
  <h2>{heading}</h2>
  {#if lead}
    <p class="lead">{lead}</p>
  {/if}
  {#if children}
    <div class="body">{@render children()}</div>
  {/if}
</section>

<style>
  h2 {
    margin: 0;
    font-size: clamp(32px, 8vw, 48px);
    font-weight: 600;
    letter-spacing: -0.04em;
    line-height: 1;
  }

  .lead {
    margin-top: 16px;
    text-align: left;
  }

  .body {
    margin-top: 28px;
  }

  .body :global(.grid) {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  @media (min-width: 640px) {
    .body :global(.grid) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (min-width: 1000px) {
    .body :global(.grid.three) {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .body :global(.grid.four) {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
</style>
