<script lang="ts">
  import { FIGMA_SITES_COMPARE, FIGMA_SITES_CTA, FIGMA_SITES_DEV, FIGMA_SITES_FAQ, FIGMA_SITES_FINE, FIGMA_SITES_HERO, FIGMA_SITES_HOME_HINT, FIGMA_SITES_KEPT, FIGMA_SITES_META, FIGMA_SITES_STEPS, IMPORT_COMMAND } from '$lib/site/figma-sites';
  import { onMount } from 'svelte';
  import { detectOs, downloadFor, Os } from '$lib/site/desktop-download';
  import InstallMenu from '$lib/site/InstallMenu.svelte';
  import { faqJsonLd } from '$lib/site/structured-data';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import CommandField from '$lib/site/CommandField.svelte';
  import Faq from '$lib/site/alternatives/Faq.svelte';
  import PixelField from '$lib/site/home/PixelField.svelte';
  import Pixel from '$lib/site/alternatives/Pixel.svelte';
  import Reasons from '$lib/site/figma-sites/Reasons.svelte';
  import FigmaMock from '$lib/site/figma-sites/FigmaMock.svelte';
  import FeegaMock from '$lib/site/figma-sites/FeegaMock.svelte';

  let os = $state(Os.Unknown);
  const download = $derived(downloadFor(os));

  onMount(() => {
    os = detectOs(navigator.userAgent);
  });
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
  <section class="hero top">
    <div class="bg" aria-hidden="true"><PixelField /></div>
    <h1 class="site-display">{FIGMA_SITES_HERO.heading}</h1>
    <p class="lead">{FIGMA_SITES_HERO.lead}</p>
    <div class="cta"><InstallMenu {download} place="figma_sites_hero" /></div>
    <p class="fine">{FIGMA_SITES_FINE}</p>
    <p class="dev">{FIGMA_SITES_DEV}</p>
    <div class="command"><CommandField command={IMPORT_COMMAND} /></div>
    <p class="fine">{FIGMA_SITES_HOME_HINT}</p>
  </section>

  <div class="compare">
    <figure>
      <FigmaMock />
      <figcaption>{FIGMA_SITES_COMPARE.original}</figcaption>
    </figure>
    <figure>
      <FeegaMock />
      <figcaption class="after">{FIGMA_SITES_COMPARE.imported}</figcaption>
    </figure>
  </div>

  <section class="block">
    <h2>how it works</h2>
    <ol class="tiles three">
      {#each FIGMA_SITES_STEPS as step, i (step.title)}
        <li>
          <span class="art"><Pixel icon={step.icon} size={9} /></span>
          <span class="label"><em>{i + 1}</em>{step.title}</span>
        </li>
      {/each}
    </ol>
  </section>

  <section class="block">
    <h2>{FIGMA_SITES_KEPT.heading}</h2>
    <Reasons />
  </section>

  <section class="block">
    <h2>questions</h2>
    <Faq items={FIGMA_SITES_FAQ} />
  </section>

  <section class="block hero">
    <h2>{FIGMA_SITES_CTA.heading}</h2>
    <p class="lead">{FIGMA_SITES_CTA.text}</p>
    <div class="cta"><InstallMenu {download} place="figma_sites" /></div>
    <p class="dev">{FIGMA_SITES_DEV}</p>
    <div class="command"><CommandField command={IMPORT_COMMAND} /></div>
  </section>
</ToolShell>

<style>
  h2 {
    margin: 0 0 24px;
    font-size: clamp(32px, 8vw, 48px);
    font-weight: 600;
    letter-spacing: -0.04em;
    line-height: 1;
    text-align: left;
  }

  .top {
    position: relative;
    isolation: isolate;
  }

  .bg {
    position: absolute;
    top: -96px;
    left: 50%;
    z-index: -1;
    width: 100vw;
    height: 560px;
    overflow: hidden;
    transform: translateX(-50%);
  }

  .bg::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to bottom, transparent, #000);
  }

  .hero h2 {
    text-align: center;
  }

  .cta {
    display: flex;
    justify-content: center;
    margin: 28px 0 0;
  }

  .command {
    width: 100%;
    max-width: 300px;
    margin-top: 10px;
    font-size: 14px;
  }

  .dev {
    margin: 36px 0 0;
    font-size: 14px;
    color: rgb(255 255 255 / 0.55);
  }

  .compare {
    display: grid;
    gap: 40px;
    width: 100%;
    margin-top: 64px;
  }

  figure {
    margin: 0;
  }

  figcaption {
    display: inline-block;
    margin-top: 12px;
    padding: 2px 10px;
    border-radius: 999px;
    background: #17181c;
    color: #c24a14;
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
  }

  figcaption.after {
    color: #2f6bff;
  }

  .tiles {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tiles li {
    display: grid;
    gap: 0;
    overflow: hidden;
    border-radius: 14px;
    background: #0d0d0d;
  }

  .art {
    display: grid;
    place-items: center;
    height: 150px;
  }

  .label {
    padding: 16px 20px 20px;
    font-size: 18px;
    letter-spacing: -0.02em;
  }

  .label em {
    margin-right: 10px;
    color: #c24a14;
    font-family: 'Fragment Mono', monospace;
    font-style: normal;
    font-size: 14px;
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
    .compare {
      grid-template-columns: 1fr 1fr;
      align-items: start;
    }

    .tiles.three {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
