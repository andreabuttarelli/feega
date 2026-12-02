<script lang="ts">
  import { COMPARE_ROWS } from './compare';
</script>

<section class="compare site-wide" aria-labelledby="compare-title">
  <h2 id="compare-title" data-agent-id="compare-title">prompt only or with feega</h2>

  <ul class="rows">
    {#each COMPARE_ROWS as row (row.topic)}
      <li class="row">
        <h3>{row.topic}</h3>
        <div class="line">
          <span class="who">prompt only</span>
          <span class="track"><span class="fill" style:width="{row.promptLevel * 100}%"></span></span>
          <span class="say">{row.prompt}</span>
        </div>
        <div class="line">
          <span class="who">with feega</span>
          <span class="track"><span class="fill feega"></span></span>
          <span class="say strong">{row.feega}</span>
        </div>
      </li>
    {/each}
  </ul>
</section>

<style>
  .compare {
    display: grid;
    gap: 32px;
    padding: var(--site-section) 20px 0;
    color: var(--site-ink);
  }

  h2 {
    margin: 0;
    font-size: clamp(40px, 4.5vw, 72px);
    line-height: 0.95;
    letter-spacing: -0.04em;
    font-weight: 600;
    text-align: center;
    text-wrap: balance;
  }

  .rows {
    display: grid;
    gap: 12px;
    margin: 0 auto;
    padding: 0;
    list-style: none;
    width: 100%;
    max-width: 960px;
  }

  .row {
    display: grid;
    gap: 14px;
    padding: 20px;
    border-radius: var(--ui-radius-md, 6px);
    background: var(--site-raised);
  }

  h3 {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.04em;
  }

  .line {
    display: grid;
    grid-template-columns: 1fr;
    gap: 6px;
    font-size: 14px;
    min-width: 0;
  }

  .who {
    color: color-mix(in srgb, var(--site-ink) 60%, transparent);
  }

  .track {
    height: 10px;
    border-radius: var(--ui-radius-xs, 2px);
    background: #2a2a2a;
    overflow: hidden;
  }

  .fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--site-line);
  }

  .fill.feega {
    width: 100%;
    background: var(--site-accent);
  }

  .say {
    overflow-wrap: break-word;
  }

  .strong {
    font-weight: 600;
  }

  @media (min-width: 810px) {
    .compare {
      padding: var(--site-section) 0 0;
    }

    .row {
      grid-template-columns: 240px 1fr;
      align-items: center;
      gap: 16px 32px;
    }

    h3 {
      grid-row: span 2;
    }

    .line {
      grid-template-columns: 90px 1fr 190px;
      align-items: center;
      gap: 16px;
    }
  }
</style>
