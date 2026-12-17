<script lang="ts">
  import Dial from './Dial.svelte';
  import { SLOP_SAMPLE, SLOP_SAMPLE_SCORE } from './index';
  import { bandOf } from './slop/score';

  const band = bandOf(SLOP_SAMPLE_SCORE);
</script>

<div class="card" aria-hidden="true">
  <div class="score">
    <Dial score={100 - SLOP_SAMPLE_SCORE} label={band.label} />
    <p>{band.label}</p>
  </div>
  <ul>
    {#each SLOP_SAMPLE as finding (finding.id)}
      <li>
        <b>{finding.title}</b>
        <span>{finding.quote}</span>
      </li>
    {/each}
  </ul>
</div>

<style>
  .card {
    display: grid;
    gap: 28px;
    align-items: center;
    max-width: 760px;
    margin: 0 auto;
    padding: 28px;
    border-radius: 14px;
    background: #000;
    text-align: left;
  }

  .score {
    display: grid;
    justify-items: center;
    gap: 10px;
  }

  .score p {
    margin: 0;
    font-family: 'Instrument Serif', serif;
    font-size: 32px;
    line-height: 1;
  }

  ul {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    gap: 4px;
    padding: 12px 14px;
    border-radius: 8px;
    background: #17181c;
  }

  b {
    font-weight: 500;
  }

  span {
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
    color: rgb(255 255 255 / 0.6);
    overflow-wrap: anywhere;
  }

  @media (min-width: 810px) {
    .card {
      grid-template-columns: auto 1fr;
      gap: 40px;
    }
  }
</style>
