<script lang="ts">
  import { CATEGORIES, DESIGN_SCORE_APP_JSON_LD, DESIGN_SCORE_CTA, DESIGN_SCORE_FAQ, DESIGN_SCORE_HERO, DESIGN_SCORE_META, DESIGN_SCORE_NOTE, DESIGN_SCORE_REPORT_PATH } from '$lib/site/tools/design-score';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import SlopForm from '$lib/site/tools/SlopForm.svelte';
  import Faq from '$lib/site/alternatives/Faq.svelte';
  import { eventAttrs } from '$lib/site/analytics/attrs';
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
  <section class="hero">
    <h1 class="site-display">{DESIGN_SCORE_HERO.heading}</h1>
    <p class="lead">{DESIGN_SCORE_HERO.lead}</p>
    <SlopForm action={DESIGN_SCORE_REPORT_PATH} button={DESIGN_SCORE_HERO.button} />
    <p class="fine">{DESIGN_SCORE_HERO.fine}</p>
  </section>

  <p class="note">{DESIGN_SCORE_NOTE}</p>

  <section class="block">
    <h2 class="site-display">what it grades</h2>
    <ul class="cats">
      {#each CATEGORIES as category (category.name)}
        <li class="cat">
          <div class="head"><b>{category.name}</b><span>{category.weight}</span></div>
          <p>{category.rule}</p>
        </li>
      {/each}
    </ul>
  </section>

  <section class="block">
    <h2 class="site-display">questions</h2>
    <Faq items={DESIGN_SCORE_FAQ} />
  </section>

  <section class="block hero">
    <h2 class="site-display">{DESIGN_SCORE_CTA.heading}</h2>
    <p class="lead">{DESIGN_SCORE_CTA.lead}</p>
    <p class="cta"><a class="primary" href={DESIGN_SCORE_CTA.href} {...eventAttrs('download_click', { target: 'download_page', place: 'design_score' })}>{DESIGN_SCORE_CTA.label}</a></p>
  </section>
</ToolShell>

<style>
  .note {
    margin: 28px 0 0;
    text-align: center;
    color: rgb(255 255 255 / 0.6);
  }

  .cats {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .cat {
    padding: 24px;
    border-radius: 16px;
    background: #0d0d0d;
  }

  .head {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 8px;
    font-size: 18px;
  }

  .head span {
    color: #ff7a33;
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
  }

  .cat p {
    margin: 0;
    color: rgb(255 255 255 / 0.65);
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
    .cats {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
