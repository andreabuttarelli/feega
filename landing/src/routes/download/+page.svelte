<script lang="ts">
  import { COFFEE_URL, GITHUB_URL } from '$lib/site/links';
  import { DOWNLOAD_META } from '$lib/site/seo';
  import { downloadJsonLd } from '$lib/site/structured-data';
  import { DOWNLOAD_PAGE } from '$lib/site/download';
  import CommandField from '$lib/site/CommandField.svelte';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import DownloadGrid from '$lib/site/home/DownloadGrid.svelte';
  import { GridPlacement } from '$lib/site/home/download-cards';

  const terminal = DOWNLOAD_PAGE.terminal;
</script>

<svelte:head>
  <title>{DOWNLOAD_META.title}</title>
  <meta name="description" content={DOWNLOAD_META.description} />
  <meta property="og:title" content={DOWNLOAD_META.title} />
  <meta property="og:description" content={DOWNLOAD_META.description} />
  <meta name="twitter:title" content={DOWNLOAD_META.title} />
  <meta name="twitter:description" content={DOWNLOAD_META.description} />
  {@html downloadJsonLd()}
</svelte:head>

<div class="raised">
  <main class="page site-wide">
    <h1>{DOWNLOAD_PAGE.heading}</h1>
    <p class="lead">{DOWNLOAD_PAGE.lead}</p>
    <p class="version">{DOWNLOAD_PAGE.version} · <a href="/changelog">what's new</a></p>

    <DownloadGrid placement={GridPlacement.Page} />

    <h2>{terminal.heading}</h2>
    <CommandField command={terminal.command} />
    <p class="note">{terminal.line} {terminal.requirement}.</p>


    <h2>{DOWNLOAD_PAGE.requirements.heading}</h2>
    <ul class="reqs">
      {#each DOWNLOAD_PAGE.requirements.items as item (item)}<li>{item}</li>{/each}
    </ul>

    <p class="links">
      <a href="/changelog">what's new</a>
      <a href={GITHUB_URL} {...eventAttrs('github_click', { place: 'download_source' })}>source</a>
      <a href={GITHUB_URL} {...eventAttrs('github_click', { place: 'download_page' })}>star on github</a>
      <a href={COFFEE_URL}>support with a coffee</a>
    </p>
    <p class="note">{DOWNLOAD_PAGE.privacy}</p>
  </main>
</div>

<style>
  .raised {
    background: var(--site-raised);
  }

  .page {
    padding: 140px 12px var(--site-section);
    color: var(--site-ink);
    font-size: 16px;
    line-height: 1.45;
  }

  h1 {
    margin: 0;
    font-size: 64px;
    line-height: 0.95;
    letter-spacing: -0.05em;
  }

  h2 {
    margin: 56px 0 16px;
    font-size: 28px;
    letter-spacing: -0.04em;
  }

  h3 {
    margin: 28px 0 12px;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: -0.02em;
    opacity: 0.7;
  }

  .lead {
    margin: 20px 0 8px;
    font-size: 20px;
    opacity: 0.7;
  }

  .version,
  .note {
    margin: 12px 0 0;
    opacity: 0.7;
  }

  a {
    color: inherit;
  }

  .reqs {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .reqs li::before {
    content: '';
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 10px;
    border-radius: var(--ui-radius-xs, 2px);
    background: #ff5100;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 24px;
    margin: 56px 0 0;
  }

  @media (min-width: 810px) {
    .page {
      padding: 160px 0 var(--site-section);
      font-size: 18px;
    }

    h1 {
      font-size: 120px;
    }

    .lead {
      font-size: 26px;
    }
  }
</style>
