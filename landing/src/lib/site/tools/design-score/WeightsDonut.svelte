<script lang="ts">
  import { CATEGORIES, weightShares } from './index';

  const SLICE_COUNT = 12;
  const RADIUS = 80;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  const GAP = 2;

  const slices = weightShares().reduce<{ name: string; share: number; offset: number; tone: number }[]>((all, row, i) => {
    const offset = all.length ? all[all.length - 1].offset + all[all.length - 1].share : 0;

    return [...all, { ...row, offset, tone: i % SLICE_COUNT }];
  }, []);
</script>

<div class="donut">
  <svg viewBox="0 0 200 200" role="img" aria-label="How the 12 categories share the 100 points">
    {#each slices as slice (slice.name)}
      <circle cx="100" cy="100" r={RADIUS} fill="none" class={`slice s${slice.tone}`} stroke-width="28" stroke-dasharray={`${Math.max(0, slice.share * CIRCUMFERENCE - GAP)} ${CIRCUMFERENCE}`} stroke-dashoffset={-slice.offset * CIRCUMFERENCE} transform="rotate(-90 100 100)" />
    {/each}
    <text x="100" y="98" text-anchor="middle" class="big">100</text>
    <text x="100" y="118" text-anchor="middle" class="small">points</text>
  </svg>
  <ul>
    {#each CATEGORIES as category, i (category.name)}
      <li>
        <span class={`dot s${i % SLICE_COUNT}`}></span>
        <b>{category.name}</b>
        <em>{category.weight}</em>
        <span>{category.short}</span>
      </li>
    {/each}
  </ul>
</div>

<style>
  .s0 {
    --tone: #ff5100;
  }

  .s1 {
    --tone: #2f6bff;
  }

  .s2 {
    --tone: #ff7a33;
  }

  .s3 {
    --tone: #8fb0ff;
  }

  .s4 {
    --tone: #c24a14;
  }

  .s5 {
    --tone: #5c8aff;
  }

  .s6 {
    --tone: #ffa066;
  }

  .s7 {
    --tone: #3a4a7a;
  }

  .s8 {
    --tone: #ffc2a0;
  }

  .s9 {
    --tone: #1f3f99;
  }

  .s10 {
    --tone: #6b6f78;
  }

  .s11 {
    --tone: #a9adb6;
  }

  .slice {
    stroke: var(--tone);
  }

  .dot {
    background: var(--tone);
  }

  .donut {
    display: grid;
    gap: 32px;
    align-items: center;
  }

  svg {
    width: 100%;
    max-width: 320px;
    margin: 0 auto;
  }

  .big {
    fill: #fff;
    font-size: 30px;
    font-weight: 600;
    letter-spacing: -0.04em;
  }

  .small {
    fill: rgb(255 255 255 / 0.5);
    font-family: 'Fragment Mono', monospace;
    font-size: 9px;
  }

  ul {
    display: grid;
    gap: 2px 28px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 10px auto 1fr;
    grid-template-areas: 'dot name weight' '. text text';
    column-gap: 10px;
    padding: 7px 0;
    border-bottom: 1px solid rgb(255 255 255 / 0.08);
  }

  .dot {
    grid-area: dot;
    align-self: center;
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }

  li b {
    grid-area: name;
    font-size: 15px;
    font-weight: 500;
  }

  li em {
    grid-area: weight;
    justify-self: end;
    color: rgb(255 255 255 / 0.5);
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    font-style: normal;
  }

  li span:not(.dot) {
    grid-area: text;
    color: rgb(255 255 255 / 0.6);
    font-size: 13px;
  }

  @media (min-width: 810px) {
    .donut {
      grid-template-columns: 320px 1fr;
      gap: 56px;
    }

    ul {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
