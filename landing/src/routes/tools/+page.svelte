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
  <p class="eyebrow">library</p>
  <h1>{TOOLS_HERO.heading}</h1>
  <p class="lead">{TOOLS_HERO.lead}</p>

  <ul class="grid">
    {#each TOOLS as tool (tool.path)}
      <li>
        <a class="tool" href={tool.path}>
          <h2>{tool.name}</h2>
          <p>{tool.blurb}</p>
          <span class="go">{tool.cta}</span>
        </a>
      </li>
    {/each}
  </ul>

  <section class="block">
    <h2>made by the Feega team</h2>
    <p class="lead">Feega is a free editor for your running app. Click an element, change it, and the change lands in your code.</p>
    <a class="primary" href={DOWNLOAD_PATH} {...eventAttrs('download_click', { target: 'download_page', place: 'tools_index' })}>download Feega</a>
  </section>
</ToolShell>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 12px;
    margin: 56px 0 0;
    padding: 0;
    list-style: none;
  }

  .tool {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 220px;
    padding: 24px;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
    text-decoration: none;
  }

  .tool:hover,
  .tool:focus-visible {
    border-color: #ff5100;
    outline: none;
  }

  .tool h2 {
    margin: 0 0 12px;
    font-size: 28px;
  }

  .tool p {
    margin: 0;
    opacity: 0.75;
  }

  .go {
    margin-top: auto;
    padding-top: 24px;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    color: #ff7a33;
  }
</style>
