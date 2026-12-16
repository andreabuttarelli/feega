<script lang="ts">
  import { FIGMA_SITES_COMPARE } from './index';
</script>

<div class="wrap" role="img" aria-label={FIGMA_SITES_COMPARE.alt}>
<div class="frame">
  <div class="bar">
    <span class="dots"><i></i><i></i><i></i></span>
    <b>carlymoss</b>
    <span class="tabs"><u class="on">design</u><u>interactions</u><u>settings</u></span>
    <span class="publish">publish</span>
  </div>
  <div class="body">
    <aside class="layers">
      <p class="tabs2"><u class="on">layers</u><u>pages</u></p>
      <ul>
        <li>home</li>
        <li class="sub">nav</li>
        <li class="sub sel">hero</li>
        <li class="sub">case studies</li>
        <li class="sub">about</li>
        <li class="sub">contact</li>
        <li>work</li>
        <li>about</li>
      </ul>
    </aside>
    <div class="canvas"><img src="/img/figma-sites/site.webp" alt="" width="1100" height="688" /></div>
    <aside class="props">
      <p class="tabs2"><u class="on">design</u><u>interactions</u></p>
      <dl>
        <dt>x</dt><dd>0</dd>
        <dt>y</dt><dd>0</dd>
        <dt>w</dt><dd>1440</dd>
        <dt>h</dt><dd>900</dd>
      </dl>
      <p>fill</p>
      <div class="swatch"><i></i>0D0D0D</div>
      <p>interactions</p>
      <div class="chip">on load, fade up</div>
    </aside>
  </div>
</div>
</div>

<style>
  .wrap {
    container-type: inline-size;
  }

  .frame {
    overflow: hidden;
    border-radius: 12px;
    background: #2c2c2c;
    color: #e6e6e6;
    font-size: calc(100cqw / 60);
    line-height: 1.3;
    text-align: left;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 1.6em;
    height: 3em;
    padding: 0 1.2em;
    background: #1e1e1e;
  }

  .dots {
    display: flex;
    gap: 0.5em;
  }

  .dots i {
    width: 0.8em;
    height: 0.8em;
    border-radius: 50%;
    background: #555;
  }

  .tabs {
    display: flex;
    gap: 1em;
    margin: 0 auto;
  }

  .tabs u {
    text-decoration: none;
    color: #888;
  }

  .tabs .on {
    color: #fff;
  }

  .publish {
    padding: 0.4em 1.2em;
    border-radius: 0.5em;
    background: #0d99ff;
    color: #fff;
  }

  .body {
    display: grid;
    grid-template-columns: 11em 1fr 12em;
    height: 33em;
  }

  aside {
    padding: 1.2em;
    background: #2c2c2c;
  }

  .tabs2 {
    display: flex;
    gap: 1em;
  }

  .tabs2 u {
    text-decoration: none;
  }

  .tabs2 .on {
    color: #fff;
  }

  aside p {
    margin: 0 0 0.8em;
    color: #888;
  }

  .layers ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .layers li {
    padding: 0.4em 0.6em;
    border-radius: 0.4em;
  }

  .layers .sub {
    margin-left: 1em;
  }

  .layers .sel {
    background: #0d99ff55;
  }

  .canvas {
    display: grid;
    place-items: center;
    padding: 1.6em;
    background: #1a1a1a;
  }

  .canvas img {
    width: 100%;
    height: auto;
    border-radius: 0.4em;
    outline: 1px solid #0d99ff;
  }

  .props dl {
    display: grid;
    grid-template-columns: 2em 1fr;
    gap: 0.3em 0;
    margin: 0 0 1.2em;
  }

  .props dt {
    color: #888;
  }

  .props dd {
    margin: 0;
  }

  .swatch {
    display: flex;
    align-items: center;
    gap: 0.6em;
    margin-bottom: 1.2em;
  }

  .swatch i {
    width: 1.4em;
    height: 1.4em;
    border: 1px solid #555;
    border-radius: 0.3em;
    background: #0d0d0d;
  }

  .chip {
    padding: 0.5em 0.7em;
    border-radius: 0.4em;
    background: #3a3a3a;
  }
</style>
