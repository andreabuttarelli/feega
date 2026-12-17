<script lang="ts">
  import { Scale } from './scale';

  let { score, label, scale = Scale.Slop }: { score: number; label: string; scale?: Scale } = $props();

  const RADIUS = 86;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  const LOW_SCORE = 25;
  const GOOD_SCORE = 75;
  const MAX_SCORE = 100;

  const arc = $derived((CIRCUMFERENCE * score) / MAX_SCORE);
  const calm = $derived(scale === Scale.Slop ? score < LOW_SCORE : score >= GOOD_SCORE);
  const tone = $derived(calm ? '#2f6bff' : '#ff5100');
  const name = $derived(scale === Scale.Slop ? 'Slop score' : 'Instant score');
</script>

<figure class="dial" aria-label={`${name} ${score} out of 100, ${label}`}>
  <svg viewBox="0 0 200 200" width="220" height="220" aria-hidden="true">
    <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="#22252d" stroke-width="14" />
    <circle cx="100" cy="100" r={RADIUS} fill="none" stroke={tone} stroke-width="14" stroke-linecap="butt" stroke-dasharray={`${arc} ${CIRCUMFERENCE}`} transform="rotate(-90 100 100)" />
  </svg>
  <figcaption>
    <span class="score" style:color={tone}>{score}</span>
    <span class="out">out of 100</span>
  </figcaption>
</figure>

<style>
  .dial {
    position: relative;
    display: grid;
    place-items: center;
    width: 220px;
    height: 220px;
    margin: 0;
    background: #0d0d0d;
    border-radius: 50%;
  }

  svg,
  figcaption {
    grid-area: 1 / 1;
  }

  figcaption {
    display: grid;
    justify-items: center;
    line-height: 1;
  }

  .score {
    font-size: 72px;
    font-weight: 600;
    letter-spacing: -0.05em;
  }

  .out {
    margin-top: 6px;
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
    color: #8a8780;
  }
</style>
