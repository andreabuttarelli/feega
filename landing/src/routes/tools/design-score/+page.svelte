<script lang="ts">
  import {
    CATEGORIES,
    CATEGORIES_HEADING,
    DESIGN_SCORE_APP_JSON_LD,
    DESIGN_SCORE_COMMAND,
    DESIGN_SCORE_COMPARE,
    DESIGN_SCORE_FAQ,
    DESIGN_SCORE_HERO,
    DESIGN_SCORE_META,
    DESIGN_SCORE_REPORT_PATH,
    DESIGN_SCORE_STEPS,
    MEASURE_HEADING,
    MEASURE_LEAD
  } from '$lib/site/tools/design-score';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import SlopForm from '$lib/site/tools/SlopForm.svelte';
  import CliMock from '$lib/site/tools/design-score/CliMock.svelte';
  import CommandField from '$lib/site/CommandField.svelte';
  import Faq from '$lib/site/alternatives/Faq.svelte';
  import PixelField from '$lib/site/home/PixelField.svelte';
  import Pixel from '$lib/site/alternatives/Pixel.svelte';
  import { faqJsonLd, script } from '$lib/site/structured-data';
</script>

<svelte:head>
  <title>{DESIGN_SCORE_META.title}</title>
  <meta name="description" content={DESIGN_SCORE_META.description} />
  <meta property="og:title" content={DESIGN_SCORE_META.title} />
  <meta property="og:description" content={DESIGN_SCORE_META.description} />
  <meta name="twitter:title" content={DESIGN_SCORE_META.title} />
  <meta name="twitter:description" content={DESIGN_SCORE_META.description} />
  {@html script(DESIGN_SCORE_APP_JSON_LD)}
  {@html faqJsonLd(DESIGN_SCORE_FAQ)}
</svelte:head>

<ToolShell>
  <section class="hero top">
    <div class="bg" aria-hidden="true"><PixelField /></div>
    <h1 class="site-display">{DESIGN_SCORE_HERO.heading}</h1>
    <p class="lead">{DESIGN_SCORE_HERO.lead}</p>
    <SlopForm action={DESIGN_SCORE_REPORT_PATH} button={DESIGN_SCORE_HERO.button} />
    <p class="fine">{DESIGN_SCORE_HERO.fine}</p>
  </section>

  <div class="compare">
    <figure>
      <img src="/img/design-score/checks-menu.png" alt={DESIGN_SCORE_COMPARE.editorAlt} width="1500" height="950" />
      <figcaption>{DESIGN_SCORE_COMPARE.editor}</figcaption>
    </figure>
    <figure>
      <CliMock />
      <figcaption class="after">{DESIGN_SCORE_COMPARE.terminal}</figcaption>
    </figure>
  </div>

  <section class="block">
    <h2>how it works</h2>
    <ol class="tiles three">
      {#each DESIGN_SCORE_STEPS as step, i (step.title)}
        <li>
          <span class="art"><Pixel icon={step.icon} size={9} /></span>
          <span class="label"><em>{i + 1}</em>{step.title}</span>
        </li>
      {/each}
    </ol>
  </section>

  <section class="block">
    <h2>{CATEGORIES_HEADING}</h2>
    <ul class="cats">
      {#each CATEGORIES as category (category.name)}
        <li class="card">
          <div class="art" aria-hidden="true">
            <span class="weight">{category.weight}</span>
            <span class="bar"><i style:width="{(category.weight / 30) * 100}%"></i></span>
          </div>
          <h3>{category.name}</h3>
          <p>{category.rule}</p>
        </li>
      {/each}
    </ul>
  </section>

  <section class="block">
    <h2>questions</h2>
    <Faq items={DESIGN_SCORE_FAQ} />
  </section>

  <section class="block hero">
    <h2>{MEASURE_HEADING}</h2>
    <p class="lead">{MEASURE_LEAD}</p>
    <div class="command"><CommandField command={DESIGN_SCORE_COMMAND} /></div>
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

  .command {
    width: 100%;
    max-width: 300px;
    margin-top: 24px;
    font-size: 14px;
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

  figure img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 12px;
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.1);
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

  .tiles,
  .cats {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tiles li {
    display: grid;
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

  .card {
    overflow: hidden;
    padding: 6px 6px 22px;
    border-radius: 14px;
    background: #0d0d0d;
  }

  .card .art {
    align-content: center;
    gap: 14px;
    height: 120px;
    border-radius: 10px;
    background: #111214;
  }

  .weight {
    font-size: 48px;
    font-weight: 600;
    letter-spacing: -0.05em;
    line-height: 1;
    color: #ff5100;
  }

  .bar {
    width: 60%;
    height: 4px;
    border-radius: 2px;
    background: #22252d;
  }

  .bar i {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: #2f6bff;
  }

  .card h3 {
    margin: 18px 16px 6px;
    font-size: 18px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }

  .card p {
    margin: 0 16px;
    color: rgb(255 255 255 / 0.65);
    font-size: 15px;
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

    .cats {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
