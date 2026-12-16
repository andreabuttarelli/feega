<script lang="ts">
  import { FIGMA_SITES_COMPARE } from './index';

  const RAIL = ['File', 'Insert', 'Search', 'CMS', 'Settings'];
  const PAGES = ['Home', 'Work', 'About'];
  const LAYERS = ['Nav', 'Hero', 'Case studies', 'About', 'Contact'];
</script>

<div class="wrap" role="img" aria-label={FIGMA_SITES_COMPARE.alt}>
  <div class="frame">
    <div class="bar">
      <b>carlymoss</b>
      <span class="actions"><u>Preview</u><u class="publish">Publish</u></span>
    </div>
    <div class="body">
      <nav class="rail">
        {#each RAIL as item, i (item)}<span class:on={i === 0}><i></i>{item}</span>{/each}
      </nav>
      <aside class="file">
        <p>Pages</p>
        <ul>
          {#each PAGES as page, i (page)}<li class:sel={i === 0}>{page}</li>{/each}
        </ul>
        <p>Layers</p>
        <ul>
          {#each LAYERS as layer, i (layer)}<li class:sel={i === 1}>{layer}</li>{/each}
        </ul>
      </aside>
      <div class="canvas">
        <div class="page">
          <header><span>Home</span><span class="add">+ breakpoint</span></header>
          <div class="points">
            <div class="bp desk"><b>Desktop · 1440</b><i style="background-image:url(/img/figma-sites/responsive-1440.webp)"></i></div>
            <div class="bp tab"><b>Tablet · 800</b><i style="background-image:url(/img/figma-sites/responsive-800.webp)"></i></div>
            <div class="bp mob"><b>Mobile · 390</b><i style="background-image:url(/img/figma-sites/responsive-390.webp)"></i></div>
          </div>
        </div>
        <div class="tools"><span>Frame</span><span>Text</span><span>Image</span><span>Shape</span><span class="ai">Actions</span></div>
      </div>
      <aside class="props">
        <p class="tabs"><u class="on">Design</u><u>Interaction</u></p>
        <dl>
          <dt>W</dt><dd>1440</dd>
          <dt>H</dt><dd>900</dd>
          <dt>X</dt><dd>0</dd>
          <dt>Y</dt><dd>0</dd>
        </dl>
        <p class="label">Fill</p>
        <div class="swatch"><i></i>0C0C0D</div>
        <p class="label">Auto layout</p>
        <div class="chip">Vertical, gap 24</div>
      </aside>
    </div>
  </div>
</div>

<style>
  .wrap {
    container-type: inline-size;
    aspect-ratio: 1.9;
  }

  .frame {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
    border-radius: 12px;
    background: #2c2c2c;
    color: #e6e6e6;
    font-size: calc(100cqw / 66);
    line-height: 1.3;
    text-align: left;
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 3em;
    padding: 0 1.2em;
    background: #1e1e1e;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 1.2em;
  }

  .actions u {
    text-decoration: none;
  }

  .publish {
    padding: 0.4em 1.2em;
    border-radius: 0.5em;
    background: #0d99ff;
    color: #fff;
  }

  .body {
    flex: 1;
    display: grid;
    grid-template-columns: 5.4em 10em 1fr 11em;
    min-height: 0;
  }

  .rail {
    display: grid;
    align-content: start;
    gap: 0.9em;
    padding: 1em 0;
    background: #1e1e1e;
    color: #888;
    font-size: 0.8em;
    text-align: center;
  }

  .rail span {
    display: grid;
    justify-items: center;
    gap: 0.3em;
  }

  .rail i {
    width: 1.6em;
    height: 1.6em;
    border-radius: 0.4em;
    background: #3a3a3a;
  }

  .rail .on {
    color: #fff;
  }

  .rail .on i {
    background: #0d99ff;
  }

  aside {
    padding: 1em;
    background: #2c2c2c;
  }

  aside p {
    margin: 0 0 0.5em;
    color: #888;
  }

  ul {
    margin: 0 0 1em;
    padding: 0;
    list-style: none;
  }

  li {
    padding: 0.3em 0.6em;
    border-radius: 0.4em;
  }

  .sel {
    background: #0d99ff55;
  }

  .canvas {
    position: relative;
    overflow: hidden;
    padding: 1.2em;
    background: #1a1a1a;
  }

  .page {
    padding: 0.8em;
    border-radius: 0.6em;
    background: #3a3a3a;
  }

  .page header {
    display: flex;
    justify-content: space-between;
    margin-bottom: 0.6em;
    color: #ccc;
  }

  .add {
    color: #888;
  }

  .points {
    display: flex;
    align-items: flex-start;
    gap: 0.8em;
  }

  .bp {
    min-width: 0;
  }

  .bp b {
    display: block;
    margin-bottom: 0.3em;
    overflow: hidden;
    color: #999;
    font-size: 0.8em;
    font-weight: 400;
    white-space: nowrap;
  }

  .bp i {
    display: block;
    aspect-ratio: 1.6;
    border-radius: 0.3em;
    background-color: #0d0d0d;
    background-position: top left;
    background-size: cover;
  }

  .desk {
    flex: 5;
    outline: 1px solid #0d99ff;
    outline-offset: 2px;
  }

  .tab {
    flex: 2;
  }

  .tab i {
    aspect-ratio: 0.9;
  }

  .mob {
    flex: 1.3;
  }

  .mob i {
    aspect-ratio: 0.5;
  }

  .tools {
    position: absolute;
    bottom: 1em;
    left: 50%;
    display: flex;
    gap: 1.2em;
    padding: 0.6em 1.2em;
    transform: translateX(-50%);
    border-radius: 0.8em;
    background: #1e1e1e;
    font-size: 0.85em;
    white-space: nowrap;
  }

  .ai {
    color: #0d99ff;
  }

  .tabs {
    display: flex;
    gap: 1em;
  }

  .tabs u {
    text-decoration: none;
  }

  .tabs .on {
    color: #fff;
  }

  dl {
    display: grid;
    grid-template-columns: 2em 1fr;
    gap: 0.3em 0;
    margin: 0 0 1em;
  }

  dt {
    color: #888;
  }

  dd {
    margin: 0;
  }

  .label {
    margin-top: 0.4em;
  }

  .swatch {
    display: flex;
    align-items: center;
    gap: 0.6em;
    margin-bottom: 1em;
  }

  .swatch i {
    width: 1.4em;
    height: 1.4em;
    border: 1px solid #555;
    border-radius: 0.3em;
    background: #0c0c0d;
  }

  .chip {
    padding: 0.5em 0.7em;
    border-radius: 0.4em;
    background: #3a3a3a;
  }
</style>
