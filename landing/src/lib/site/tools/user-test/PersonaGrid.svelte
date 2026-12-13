<script lang="ts">
  import PixelFace from './PixelFace.svelte';
  import { PERSONAS_CAPTION, PERSONAS_HEADING, PERSONAS_LEAD, USER_TEST_PERSONAS } from './personas';

  const TRAIL_W = 100;
  const TRAIL_H = 28;
  const PERCENT = 100;

  const trail = (values: readonly number[]): string =>
    values.map((v, i) => `${(i / (values.length - 1)) * TRAIL_W},${TRAIL_H - (v / PERCENT) * TRAIL_H}`).join(' ');
</script>

<div class="head">
  <h2 class="site-display">{PERSONAS_HEADING}</h2>
  <span class="caption">{PERSONAS_CAPTION}</span>
</div>
<p class="intro">{PERSONAS_LEAD}</p>

<div class="grid">
  {#each USER_TEST_PERSONAS as p (p.name)}
    <div class="persona">
      <div class="top">
        <PixelFace face={p.face} />
        <div>
          <span class="who">{p.name}</span>
          <span class="meta">on a {p.device}</span>
        </div>
      </div>
      <p class="goal">goal: {p.goal}</p>
      <p class="result">{p.result}</p>

      <div class="gauge">
        <span>mood</span>
        <i><u style:width="{p.mood}%"></u></i>
        <span>{p.mood}</span>
      </div>
      <div class="gauge">
        <span>patience</span>
        <i><u class="blue" style:width="{p.patience}%"></u></i>
        <span>{p.patience}</span>
      </div>

      <svg class="trail" viewBox="0 0 {TRAIL_W} {TRAIL_H}" preserveAspectRatio="none" role="img" aria-label="Mood over time for {p.name}">
        <polyline points={trail(p.moodTrail)} fill="none" stroke="#ff5100" stroke-width="2" vector-effect="non-scaling-stroke" />
      </svg>

      <dl class="stats">
        <div><dt>time</dt><dd>{p.seconds}s</dd></div>
        <div><dt>clicks</dt><dd>{p.clicks}</dd></div>
        <div><dt>pages</dt><dd>{p.pages}</dd></div>
      </dl>

      <p class="verdict" class:yes={p.wouldBuy}>would buy: {p.wouldBuy ? 'yes' : 'no'}, {p.confidence}% sure</p>
    </div>
  {/each}
</div>

<style>
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 16px;
  }

  .head :global(h2) {
    margin: 0;
  }

  .caption {
    padding: 2px 10px;
    border: 1px solid #2f6bff;
    border-radius: 999px;
    color: #8fb0ff;
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
  }

  .intro {
    max-width: 640px;
    margin: 14px 0 24px;
    color: rgb(255 255 255 / 0.6);
  }

  .grid {
    display: grid;
    gap: 12px;
  }

  .persona {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 24px;
    border-radius: 16px;
    background: #0d0d0d;
  }

  .top {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .top :global(svg) {
    width: 48px;
    height: 48px;
  }

  .who {
    display: block;
    font-size: 18px;
    font-weight: 500;
  }

  .meta {
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
    color: rgb(255 255 255 / 0.55);
  }

  .persona p {
    margin: 0;
  }

  .goal {
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    color: #8fb0ff;
  }

  .result {
    min-height: 3.2em;
    color: rgb(255 255 255 / 0.85);
  }

  .gauge {
    display: grid;
    grid-template-columns: 64px 1fr 28px;
    align-items: center;
    gap: 10px;
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
    color: rgb(255 255 255 / 0.6);
  }

  .gauge i {
    display: block;
    height: 6px;
    border-radius: 999px;
    background: #17181c;
    overflow: hidden;
  }

  .gauge u {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: #ff5100;
    text-decoration: none;
  }

  .gauge u.blue {
    background: #2f6bff;
  }

  .trail {
    width: 100%;
    height: 28px;
  }

  .stats {
    display: flex;
    gap: 20px;
    margin: 0;
  }

  .stats dt {
    font-size: 12px;
    color: rgb(255 255 255 / 0.5);
  }

  .stats dd {
    margin: 0;
    font-family: 'Fragment Mono', monospace;
  }

  .verdict {
    margin-top: auto !important;
    padding-top: 10px;
    border-top: 1px solid rgb(255 255 255 / 0.12);
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    color: #8fb0ff;
  }

  .verdict.yes {
    color: #ff7a33;
  }

  @media (min-width: 640px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (min-width: 960px) {
    .grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
