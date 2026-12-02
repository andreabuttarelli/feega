<script lang="ts">
  import OpenSource from './OpenSource.svelte';
  import { COMPARE_STATS } from './compare';
</script>

<OpenSource />

<section class="compare site-wide" aria-label="what Feega changes">
  {#each COMPARE_STATS as stat (stat.headline)}
    <div class="stat">
      <p class="small">{stat.above}</p>
      <p class="big">{stat.headline}</p>
      <p class="small">{stat.below}</p>
    </div>
  {/each}
</section>

<style>
  .compare {
    display: grid;
    gap: 64px;
    padding: 64px 20px 0;
    color: var(--site-ink);
    text-align: center;
  }

  .stat {
    display: grid;
    gap: 12px;
    min-width: 0;
  }

  p {
    margin: 0;
  }

  .small {
    font-size: 20px;
    line-height: 24px;
    letter-spacing: -0.02em;
    color: color-mix(in srgb, var(--site-ink) 70%, transparent);
  }

  .big {
    white-space: pre-line;
    font-size: clamp(48px, 13vw, 64px);
    line-height: 1;
    letter-spacing: -0.05em;
    font-weight: 600;
    padding-bottom: 0.1em;
    background: linear-gradient(180deg, #d9ffee 0%, #2f6fd0 100%);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    overflow-wrap: break-word;
  }

  @media (min-width: 810px) {
    .compare {
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      padding: 96px 0 0;
    }

    .big {
      font-size: clamp(56px, 7vw, 112px);
    }
  }
</style>
