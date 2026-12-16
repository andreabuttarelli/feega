<script lang="ts">
  import { FIGMA_SITES_COMPARE, FIGMA_SITES_CTA, FIGMA_SITES_FAQ, FIGMA_SITES_FINE, FIGMA_SITES_HERO, FIGMA_SITES_HOME_HINT, FIGMA_SITES_KEPT, FIGMA_SITES_META, FIGMA_SITES_STEPS, IMPORT_COMMAND } from '$lib/site/figma-sites';
  import { DOWNLOAD_PATH } from '$lib/site/links';
  import { faqJsonLd } from '$lib/site/structured-data';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import CommandField from '$lib/site/CommandField.svelte';
  import PixelField from '$lib/site/home/PixelField.svelte';
  import Faq from '$lib/site/alternatives/Faq.svelte';
</script>

<svelte:head>
  <title>{FIGMA_SITES_META.title}</title>
  <meta name="description" content={FIGMA_SITES_META.description} />
  <meta property="og:title" content={FIGMA_SITES_META.title} />
  <meta property="og:description" content={FIGMA_SITES_META.description} />
  <meta name="twitter:title" content={FIGMA_SITES_META.title} />
  <meta name="twitter:description" content={FIGMA_SITES_META.description} />
  {@html faqJsonLd(FIGMA_SITES_FAQ)}
</svelte:head>

<ToolShell>
  <section class="hero">
    <h1 class="site-display">{FIGMA_SITES_HERO.heading}</h1>
    <p class="lead">{FIGMA_SITES_HERO.lead}</p>
    <div class="command"><CommandField command={IMPORT_COMMAND} /></div>
    <p class="fine">{FIGMA_SITES_HOME_HINT}</p>
    <p class="fine">{FIGMA_SITES_FINE}</p>
  </section>

  <div class="box">
    <PixelField />
    <div class="inset">
      <figure>
        <img src="/img/figma-sites/original.webp" alt={FIGMA_SITES_COMPARE.alt} width="1100" height="688" />
        <figcaption>{FIGMA_SITES_COMPARE.original}</figcaption>
      </figure>
      <figure>
        <img src="/img/figma-sites/imported.webp" alt={FIGMA_SITES_COMPARE.alt} width="1100" height="688" />
        <figcaption>{FIGMA_SITES_COMPARE.imported}</figcaption>
      </figure>
    </div>
  </div>

  <section class="block">
    <h2 class="site-display">how it works</h2>
    <ol class="steps">
      {#each FIGMA_SITES_STEPS as step, i (step.title)}
        <li>
          <span class="num">{i + 1}</span>
          <b>{step.title}</b>
          <span>{step.body}</span>
        </li>
      {/each}
    </ol>
  </section>

  <section class="block">
    <h2 class="site-display">{FIGMA_SITES_KEPT.heading}</h2>
    <ul class="kept">
      {#each FIGMA_SITES_KEPT.items as item (item)}<li>{item}</li>{/each}
    </ul>
  </section>

  <section class="block">
    <h2 class="site-display">questions</h2>
    <Faq items={FIGMA_SITES_FAQ} />
  </section>

  <section class="block hero">
    <h2 class="site-display">{FIGMA_SITES_CTA.heading}</h2>
    <p class="lead">{FIGMA_SITES_CTA.text}</p>
    <p class="cta"><a class="primary" href={DOWNLOAD_PATH} {...eventAttrs('download_click', { target: 'download_page', place: 'figma_sites' })}>{FIGMA_SITES_CTA.label}</a></p>
  </section>
</ToolShell>

<style>
  .command {
    width: 100%;
    max-width: 360px;
    margin-top: 28px;
  }

  .inset {
    position: relative;
    display: grid;
    gap: 16px;
    padding: 24px;
  }

  figure {
    margin: 0;
  }

  img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 10px;
    background: #000;
  }

  figcaption {
    display: inline-block;
    margin-top: 8px;
    padding: 2px 10px;
    border-radius: 999px;
    background: #000;
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
    color: #c24a14;
  }

  figure:last-child figcaption {
    color: #2f6bff;
  }

  .steps,
  .kept {
    display: grid;
    gap: 10px;
    margin: 28px 0 0;
    padding: 0;
    list-style: none;
  }

  .steps li,
  .kept li {
    display: grid;
    gap: 6px;
    padding: 20px;
    border-radius: 14px;
    background: #0d0d0d;
    text-align: left;
  }

  .steps span:last-child {
    color: rgb(255 255 255 / 0.65);
  }

  .num {
    font-family: 'Fragment Mono', monospace;
    color: #c24a14;
  }

  .cta {
    margin: 28px 0 0;
  }

  .block :global(.faq details) {
    padding: 16px 0;
    border-bottom: 1px solid rgb(255 255 255 / 0.12);
  }

  .block :global(.faq summary) {
    cursor: pointer;
    font-size: 18px;
  }

  .block :global(.faq p) {
    margin: 10px 0 0;
    max-width: 70ch;
    color: rgb(255 255 255 / 0.65);
  }

  @media (min-width: 810px) {
    .inset {
      grid-template-columns: 1fr 1fr;
    }

    .steps,
    .kept {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
