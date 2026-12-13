<script lang="ts">
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import { TOOLS, TOOLS_HERO, TOOLS_META } from '$lib/site/tools';
  import { DOWNLOAD_PATH } from '$lib/site/links';
  import { eventAttrs } from '$lib/site/analytics/attrs';
</script>

<svelte:head>
  <title>{TOOLS_META.title}</title>
  <meta name="description" content={TOOLS_META.description} />
  <meta property="og:title" content={TOOLS_META.title} />
  <meta property="og:description" content={TOOLS_META.description} />
  <meta name="twitter:title" content={TOOLS_META.title} />
  <meta name="twitter:description" content={TOOLS_META.description} />
</svelte:head>

<ToolShell>
  <section class="hero">
    <h1 class="site-display">{TOOLS_HERO.heading}</h1>
    <p class="lead">{TOOLS_HERO.lead}</p>
  </section>

  <ul class="grid">
    {#each TOOLS as tool (tool.path)}
      <li>
        <a class="tool" href={tool.path}>
          <h2 class="site-display">{tool.name}</h2>
          <p>{tool.blurb}</p>
          <span class="go">{tool.cta}</span>
        </a>
      </li>
    {/each}
  </ul>

  <section class="block hero">
    <h2 class="site-display">made by the Feega team</h2>
    <p class="lead">Feega is a free editor for your running app. Click an element, change it, and the change lands in your code.</p>
    <p class="cta"><a class="primary" href={DOWNLOAD_PATH} {...eventAttrs('download_click', { target: 'download_page', place: 'tools_index' })}>download Feega</a></p>
  </section>
</ToolShell>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
    gap: 12px;
    margin: 64px 0 0;
    padding: 0;
    list-style: none;
  }

  .tool {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 220px;
    padding: 28px;
    border-radius: 16px;
    background: #0d0d0d;
    text-decoration: none;
  }

  .tool:hover,
  .tool:focus-visible {
    background: #17181c;
    outline: none;
  }

  .tool h2 {
    margin: 0 0 12px;
    font-size: 40px;
  }

  .tool p {
    margin: 0;
    color: rgb(255 255 255 / 0.65);
  }

  .go {
    margin-top: auto;
    padding-top: 24px;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    color: #c24a14;
  }

  .cta {
    margin: 28px 0 0;
  }
</style>
