<script lang="ts">
  import { CATEGORIES, weightShares } from './index';

  const PALETTE = ['#ff5100', '#2f6bff', '#ff7a33', '#8fb0ff', '#c24a14', '#5c8aff', '#ffa066', '#3a4a7a', '#ffc2a0', '#1f3f99', '#6b6f78', '#a9adb6'];
  const RADIUS = 80;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  const GAP = 2;

  const slices = weightShares().reduce<{ name: string; share: number; offset: number; colour: string }[]>((all, row, i) => {
    const offset = all.length ? all[all.length - 1].offset + all[all.length - 1].share : 0;

    return [...all, { ...row, offset, colour: PALETTE[i % PALETTE.length] }];
  }, []);
</script>

<div class="donut">
  <svg viewBox="0 0 200 200" role="img" aria-label="How the 12 categories share the 100 points">
    {#each slices as slice (slice.name)}
      <circle cx="100" cy="100" r={RADIUS} fill="none" stroke={slice.colour} stroke-width="28" stroke-dasharray={`${Math.max(0, slice.share * CIRCUMFERENCE - GAP)} ${CIRCUMFERENCE}`} stroke-dashoffset={-slice.offset * CIRCUMFERENCE} transform="rotate(-90 100 100)" />
    {/each}
    <text x="100" y="98" text-anchor="middle" class="big">100</text>
    <text x="100" y="118" text-anchor="middle" class="small">points</text>
  </svg>
  <ul>
    {#each CATEGORIES as category, i (category.name)}
      <li>
        <i style:background={PALETTE[i % PALETTE.length]}></i>
        <b>{category.name}</b>
        <em>{category.weight}</em>
        <span>{category.short}</span>
      </li>
    {/each}
  </ul>
</div>

<style>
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

  li i {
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

  li span {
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
