<script lang="ts">
  import { Goal } from '../welcome/welcome';

  type Props = { goal: Goal };

  let { goal }: Props = $props();

  const ROWS = [0, 1, 2, 3];
  const BARS = [18, 30, 24, 40, 34];
  const DOTS = [-2, -1, 0, 1, 2];
</script>

<svg class="preview" viewBox="0 0 160 72" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
  {#if goal === Goal.Interface}
    <rect class="paper" x="22" y="10" width="116" height="52" rx="6" />
    <rect class="ink" x="34" y="20" width="44" height="5" rx="2.5" />
    <rect class="faint" x="34" y="29" width="30" height="4" rx="2" />
    <rect class="fill recolour" x="34" y="41" width="36" height="13" rx="4" />
    <rect class="outline" x="31.5" y="38.5" width="41" height="18" rx="2" />
    <path class="pointer" d="M0 0l3.6 13 2.7-5.2 5.4-2z" />
  {:else if goal === Goal.Paths}
    <rect class="paper" x="14" y="13" width="44" height="46" rx="5" />
    <rect class="fill" x="20" y="19" width="32" height="14" rx="3" />
    <rect class="faint" x="20" y="38" width="24" height="4" rx="2" />
    <rect class="ink" x="20" y="47" width="14" height="6" rx="3" />
    <path class="route" d="M36 50H74C82 50 80 36 88 36H98" />
    <path class="tip" d="M96 32l6 4-6 4z" />
    <rect class="paper" x="103" y="13" width="44" height="46" rx="5" />
    <rect class="other" x="109" y="19" width="14" height="14" rx="3" />
    <rect class="faint" x="127" y="20" width="14" height="4" rx="2" />
    <rect class="faint" x="109" y="39" width="32" height="4" rx="2" />
    <rect class="faint" x="109" y="47" width="22" height="4" rx="2" />
  {:else if goal === Goal.Boards}
    <rect class="fill" x="30" y="6" width="46" height="60" rx="4" />
    {#each DOTS as x (x)}{#each DOTS as y (y)}<circle class="dot" cx={53 + x * 6.4} cy={28 + y * 6.4} r={Math.max(0.5, 3.1 - Math.hypot(x, y) * 0.95)} style:--late={`${Math.hypot(x, y) * 0.16}s`} />{/each}{/each}
    <rect class="light" x="35" y="54" width="26" height="5" rx="2.5" />
    <rect class="paper" x="82" y="6" width="48" height="27" rx="4" />
    <circle class="other" cx="118" cy="19.5" r="7.5" />
    <rect class="ink" x="87" y="23" width="17" height="4" rx="2" />
    <rect class="other" x="82" y="39" width="48" height="27" rx="4" />
    <path class="line" d="M82 58c10-14 16-14 24-5s14 6 24-6" />
  {:else if goal === Goal.Data}
    <rect class="paper" x="20" y="9" width="120" height="54" rx="6" />
    {#each ROWS as row (row)}
      <rect class="row" x="24" y={13 + row * 12} width="112" height="10" rx="3" style:--late={`${row * 0.9}s`} />
      <circle class={row % 2 ? 'other' : 'fill'} cx="32" cy={18 + row * 12} r="2.8" />
      <rect class="ink" x="40" y={16 + row * 12} width={[34, 26, 40, 30][row]} height="4" rx="2" />
      <rect class="faint" x="112" y={16 + row * 12} width={[18, 14, 18, 12][row]} height="4" rx="2" />
    {/each}
  {:else}
    <rect class="paper" x="20" y="9" width="120" height="54" rx="6" />
    <rect class="ink" x="30" y="18" width="24" height="8" rx="3" />
    <rect class="faint" x="30" y="31" width="32" height="4" rx="2" />
    <rect class="faint" x="30" y="39" width="22" height="4" rx="2" />
    {#each BARS as height, at (at)}<rect class={at === 3 ? 'accent bar' : 'soft bar'} x={76 + at * 11.5} y={56 - height} width="7.5" {height} rx="2" style:--late={`${at * 0.12}s`} />{/each}
  {/if}
</svg>

<style>
  .preview {
    display: block;
    width: 100%;
    height: 100%;
  }

  .paper {
    fill: color-mix(in srgb, var(--ui-text) 11%, transparent);
  }

  .ink {
    fill: var(--ui-text-2);
  }

  .faint {
    fill: color-mix(in srgb, var(--ui-text) 20%, transparent);
  }

  .fill {
    fill: color-mix(in srgb, var(--ui-text) 38%, transparent);
  }

  .other {
    fill: color-mix(in srgb, var(--ui-text) 26%, transparent);
  }

  .accent {
    fill: var(--ui-accent);
  }

  .soft {
    fill: color-mix(in srgb, var(--ui-text) 22%, transparent);
  }

  .light,
  .dot {
    fill: var(--ui-bg);
  }

  .outline,
  .route {
    fill: none;
    stroke: var(--ui-accent);
    stroke-width: 1.4;
  }

  .route {
    stroke-width: 2;
    stroke-dasharray: 5 4;
    animation: flow 1.6s linear infinite;
  }

  .tip {
    fill: var(--ui-accent);
  }

  .line {
    fill: none;
    stroke: var(--ui-bg);
    stroke-width: 2.4;
  }

  .pointer {
    fill: #fff;
    stroke: #111;
    stroke-width: 1.2;
    translate: 64px 47px;
    animation: click 4s cubic-bezier(0.65, 0, 0.35, 1) infinite;
  }

  .recolour {
    animation: recolour 4s linear infinite;
  }

  .row {
    fill: color-mix(in srgb, var(--ui-accent) 22%, transparent);
    opacity: 0;
    animation: lit 3.6s linear var(--late) infinite;
  }

  .dot {
    transform-box: fill-box;
    transform-origin: center;
    animation: breathe 3s ease-in-out var(--late) infinite;
  }

  .bar {
    transform-box: fill-box;
    transform-origin: bottom;
    animation: grow 4s cubic-bezier(0.16, 1, 0.3, 1) var(--late) infinite;
  }

  @keyframes flow {
    to {
      stroke-dashoffset: -18;
    }
  }

  @keyframes click {
    0%,
    12% {
      translate: 104px 62px;
    }
    40%,
    80% {
      translate: 64px 47px;
    }
    100% {
      translate: 104px 62px;
    }
  }

  @keyframes recolour {
    0%,
    46% {
      fill: color-mix(in srgb, var(--ui-text) 38%, transparent);
    }
    50%,
    90% {
      fill: var(--ui-accent);
    }
    100% {
      fill: color-mix(in srgb, var(--ui-text) 38%, transparent);
    }
  }

  @keyframes lit {
    0%,
    24% {
      opacity: 1;
    }
    26%,
    100% {
      opacity: 0;
    }
  }

  @keyframes breathe {
    50% {
      scale: 0.72;
    }
  }

  @keyframes grow {
    0% {
      scale: 1 0.1;
    }
    30%,
    100% {
      scale: 1 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .preview * {
      animation: none;
    }

    .row:first-of-type {
      opacity: 1;
    }
  }
</style>
