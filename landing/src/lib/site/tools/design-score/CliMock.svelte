<script lang="ts">
  import { DESIGN_SCORE_COMMAND, DESIGN_SCORE_COMPARE } from './index';

  const ROWS = [
    { name: 'typography', desktop: 80, mobile: 79 },
    { name: 'colour', desktop: 67, mobile: 69 },
    { name: 'hierarchy', desktop: 77, mobile: 77 },
    { name: 'layout', desktop: 90, mobile: 91 },
    { name: 'copy', desktop: 100, mobile: 100 },
    { name: 'slop', desktop: 43, mobile: 43 },
    { name: 'craft', desktop: 100, mobile: 67 }
  ] as const;

  const LOW = 70;
</script>

<div class="term" role="img" aria-label="The output of npx feega score: an overall score and a score per category at desktop and phone size">
  <p class="cmd"><span>$</span> {DESIGN_SCORE_COMMAND} 1752.vc</p>
  <p class="total"><b>43</b>/100 <em>desktop 48 · mobile 31</em></p>
  <table>
    <thead>
      <tr><th>category</th><th>desktop</th><th>mobile</th></tr>
    </thead>
    <tbody>
      {#each ROWS as row (row.name)}
        <tr>
          <td>{row.name}</td>
          <td class:low={row.desktop < LOW}>{row.desktop}</td>
          <td class:low={row.mobile < LOW}>{row.mobile}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="hint">{DESIGN_SCORE_COMPARE.terminalHint}</p>
</div>

<style>
  .term {
    box-sizing: border-box;
    width: 100%;
    aspect-ratio: 1.58;
    padding: 24px 28px;
    overflow: hidden;
    border-radius: 12px;
    background: #0a0a0a;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.1);
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    line-height: 1.5;
    text-align: left;
  }

  p {
    margin: 0;
  }

  .cmd {
    color: rgb(255 255 255 / 0.85);
  }

  .cmd span {
    color: rgb(255 255 255 / 0.4);
  }

  .total {
    margin: 10px 0 10px;
    color: rgb(255 255 255 / 0.6);
  }

  .total b {
    color: #ff5100;
    font-size: 30px;
    font-weight: 500;
    letter-spacing: -0.04em;
  }

  .total em {
    margin-left: 8px;
    font-style: normal;
    color: #8fb0ff;
  }

  table {
    border-collapse: collapse;
    width: 100%;
    max-width: 420px;
  }

  th {
    color: rgb(255 255 255 / 0.4);
    font-weight: 400;
  }

  th,
  td {
    padding: 1px 0;
  }

  th:not(:first-child),
  td:not(:first-child) {
    text-align: right;
  }

  td {
    color: #8fb0ff;
  }

  td:first-child {
    color: rgb(255 255 255 / 0.75);
  }

  td.low {
    color: #ff7a33;
  }

  .hint {
    margin-top: 10px;
    color: rgb(255 255 255 / 0.4);
    font-size: 12px;
  }

  @media (max-width: 809.98px) {
    .term {
      aspect-ratio: auto;
      padding: 18px;
      font-size: 12px;
    }
  }
</style>
