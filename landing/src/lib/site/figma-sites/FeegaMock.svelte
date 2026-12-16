<script lang="ts">
  import { FIGMA_SITES_COMPARE } from './index';
</script>

<div class="stack" role="img" aria-label={FIGMA_SITES_COMPARE.alt}>
  <div class="code">
    <div class="tabbar"><span class="file">index.astro</span><span>global.css</span></div>
    <pre><code><span class="k">---</span>
<span class="k">import</span> Layout <span class="k">from</span> <span class="s">'../layouts/Layout.astro'</span>;
<span class="k">import</span> Hero <span class="k">from</span> <span class="s">'../components/Hero.astro'</span>;
<span class="k">---</span>
&lt;<span class="t">Layout</span> <span class="a">title</span>=<span class="s">"Carly Moss"</span>&gt;
  &lt;<span class="t">Hero</span> /&gt;
  &lt;<span class="t">section</span> <span class="a">class</span>=<span class="s">"work"</span>&gt;
    &lt;<span class="t">h2</span>&gt;Case Studies&lt;/<span class="t">h2</span>&gt;
  &lt;/<span class="t">section</span>&gt;
&lt;/<span class="t">Layout</span>&gt;</code></pre>
  </div>
  <div class="app">
    <div class="bar">
      <span class="dots"><i></i><i></i><i></i></span>
      <b>feega</b>
      <span class="route">/</span>
    </div>
    <div class="body">
      <div class="preview"><img src="/img/figma-sites/imported.webp" alt="" width="1100" height="688" /></div>
      <aside>
        <p>hero</p>
        <dl>
          <dt>font</dt><dd>Instrument Serif</dd>
          <dt>size</dt><dd>96</dd>
          <dt>color</dt><dd>#FFFFFF</dd>
        </dl>
        <div class="saved">saved to index.astro</div>
      </aside>
    </div>
  </div>
</div>

<style>
  .stack {
    container-type: inline-size;
    position: relative;
    padding: 0 0 8cqw 8cqw;
  }

  .code,
  .app {
    font-size: calc(100cqw / 62);
    line-height: 1.3;
    text-align: left;
  }

  .code {
    position: absolute;
    left: 0;
    bottom: 0;
    width: 62%;
    overflow: hidden;
    border-radius: 12px;
    background: #14161a;
    color: #cdd3de;
  }

  .tabbar {
    display: flex;
    gap: 1.2em;
    padding: 0.8em 1.2em;
    background: #0e1013;
    color: #6b7280;
  }

  .tabbar .file {
    color: #fff;
  }

  pre {
    margin: 0;
    padding: 1.2em;
    overflow: hidden;
    font-family: 'Fragment Mono', 'DM Mono', monospace;
    font-size: 0.95em;
    line-height: 1.6;
  }

  .k {
    color: #ff7a33;
  }

  .s {
    color: #7fb2ff;
  }

  .t {
    color: #ffb27a;
  }

  .a {
    color: #9fc0ff;
  }

  .app {
    position: relative;
    width: 92%;
    margin-left: auto;
    overflow: hidden;
    border-radius: 12px;
    background: #1b1b1d;
    color: #e6e6e6;
    box-shadow: 0 2em 4em #000a;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 1.4em;
    height: 3em;
    padding: 0 1.2em;
    background: #111;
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

  .route {
    margin-left: auto;
    padding: 0.2em 1em;
    border-radius: 0.5em;
    background: #2a2a2d;
    color: #999;
  }

  .body {
    display: grid;
    grid-template-columns: 1fr 12em;
    height: 33em;
  }

  .preview {
    display: grid;
    place-items: center;
    padding: 1.6em;
    background: #0d0d0d;
  }

  .preview img {
    width: 100%;
    height: auto;
    border-radius: 0.4em;
    outline: 2px solid #ff5100;
  }

  aside {
    padding: 1.2em;
  }

  aside p {
    margin: 0 0 0.8em;
    color: #ff7a33;
  }

  dl {
    display: grid;
    grid-template-columns: 3.4em 1fr;
    gap: 0.4em 0;
    margin: 0 0 1.4em;
  }

  dt {
    color: #888;
  }

  dd {
    margin: 0;
  }

  .saved {
    padding: 0.5em 0.7em;
    border-radius: 0.4em;
    background: #2f6bff33;
    color: #8fb0ff;
  }
</style>
