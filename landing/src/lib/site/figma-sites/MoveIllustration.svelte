<svg class="move" viewBox="0 0 960 360" role="img" aria-label="A site moving from a figma.site browser window to a code editor on your machine">
  <rect x="20" y="40" width="360" height="280" rx="10" class="win" />
  <rect x="20" y="40" width="360" height="36" rx="10" class="bar" />
  <rect x="64" y="50" width="220" height="16" rx="8" class="pill" />
  <text x="76" y="62" class="mono">name.figma.site</text>
  <rect x="44" y="104" width="180" height="22" rx="4" class="block hot" />
  <rect x="44" y="140" width="300" height="12" rx="4" class="block" />
  <rect x="44" y="162" width="250" height="12" rx="4" class="block" />
  <rect x="44" y="200" width="140" height="90" rx="6" class="block blue" />
  <rect x="200" y="200" width="140" height="90" rx="6" class="block" />

  <g class="travel">
    <rect x="0" y="0" width="120" height="76" rx="8" class="card" />
    <rect x="12" y="14" width="64" height="9" rx="3" class="block hot" />
    <rect x="12" y="34" width="96" height="6" rx="3" class="block" />
    <rect x="12" y="48" width="80" height="6" rx="3" class="block" />
  </g>

  <path d="M392 180 H568" class="arrow" />
  <path d="M556 168 L570 180 L556 192" class="arrow" />

  <rect x="580" y="40" width="360" height="280" rx="10" class="win dark" />
  <rect x="580" y="40" width="360" height="36" rx="10" class="bar dark" />
  <circle cx="602" cy="58" r="5" class="dot" />
  <circle cx="620" cy="58" r="5" class="dot" />
  <circle cx="638" cy="58" r="5" class="dot" />
  <text x="660" y="62" class="mono">src/pages/index.astro</text>
  <g class="lines">
    <rect x="604" y="100" width="90" height="10" rx="3" class="code blue" />
    <rect x="620" y="124" width="220" height="10" rx="3" class="code" />
    <rect x="620" y="148" width="170" height="10" rx="3" class="code hot" />
    <rect x="620" y="172" width="250" height="10" rx="3" class="code" />
    <rect x="620" y="196" width="130" height="10" rx="3" class="code" />
    <rect x="604" y="220" width="70" height="10" rx="3" class="code blue" />
    <rect x="604" y="256" width="200" height="10" rx="3" class="code" />
  </g>
</svg>

<style>
  .move {
    display: block;
    width: 100%;
    height: auto;
  }

  .win {
    fill: #fff;
    stroke: rgb(240 238 233 / 0.25);
  }

  .win.dark {
    fill: #0a0a0a;
  }

  .bar {
    fill: #ececec;
  }

  .bar.dark {
    fill: #1a1a1a;
  }

  .pill {
    fill: #fff;
  }

  .dot {
    fill: rgb(240 238 233 / 0.35);
  }

  .mono {
    font-family: 'DM Mono', monospace;
    font-size: 11px;
    fill: rgb(240 238 233 / 0.7);
  }

  .bar:not(.dark) ~ .mono {
    fill: #333;
  }

  .block {
    fill: #d9d9d9;
  }

  .block.hot {
    fill: #ff5100;
  }

  .block.blue {
    fill: #2f6bff;
  }

  .card {
    fill: #fff;
    stroke: #2f6bff;
    stroke-width: 2;
  }

  .arrow {
    fill: none;
    stroke: rgb(240 238 233 / 0.5);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .code {
    fill: rgb(240 238 233 / 0.28);
    transform-box: fill-box;
    transform-origin: left;
    animation: type 6s ease-in-out infinite;
  }

  .code.hot {
    fill: #ff5100;
  }

  .code.blue {
    fill: #2f6bff;
  }

  .lines .code:nth-child(2) {
    animation-delay: 0.2s;
  }

  .lines .code:nth-child(3) {
    animation-delay: 0.4s;
  }

  .lines .code:nth-child(4) {
    animation-delay: 0.6s;
  }

  .lines .code:nth-child(5) {
    animation-delay: 0.8s;
  }

  .lines .code:nth-child(6) {
    animation-delay: 1s;
  }

  .lines .code:nth-child(7) {
    animation-delay: 1.2s;
  }

  .travel {
    animation: travel 6s cubic-bezier(0.87, 0, 0.13, 1) infinite;
  }

  @keyframes travel {
    0%,
    10% {
      transform: translate(130px, 120px);
      opacity: 0;
    }

    18% {
      opacity: 1;
    }

    55%,
    70% {
      transform: translate(640px, 130px);
      opacity: 1;
    }

    80%,
    100% {
      transform: translate(640px, 130px);
      opacity: 0;
    }
  }

  @keyframes type {
    0%,
    45% {
      transform: scaleX(0);
    }

    65%,
    92% {
      transform: scaleX(1);
    }

    100% {
      transform: scaleX(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .travel {
      animation: none;
      opacity: 0;
    }

    .code {
      animation: none;
    }
  }
</style>
