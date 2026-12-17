<script lang="ts">
  import { RULES_BY_GROUP, SLOP_APP_JSON_LD, SLOP_CTA, SLOP_FAQ, SLOP_GROUP_INTRO, SLOP_HERO, SLOP_META, SLOP_NOTE, SLOP_ALL_RULES } from '$lib/site/tools';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import SlopForm from '$lib/site/tools/SlopForm.svelte';
  import SlopGrid from '$lib/site/tools/SlopGrid.svelte';
  import SampleCard from '$lib/site/tools/SampleCard.svelte';
  import PixelField from '$lib/site/home/PixelField.svelte';
  import DesignScoreSection from '$lib/site/tools/design-score/DesignScoreSection.svelte';
  import { DESIGN_SCORE_FAQ } from '$lib/site/tools/design-score';
  import Faq from '$lib/site/alternatives/Faq.svelte';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import { faqJsonLd, script } from '$lib/site/structured-data';

  const FAQ = [...SLOP_FAQ, ...DESIGN_SCORE_FAQ];
</script>

<svelte:head>
  <title>{SLOP_META.title}</title>
  <meta name="description" content={SLOP_META.description} />
  <meta property="og:title" content={SLOP_META.title} />
  <meta property="og:description" content={SLOP_META.description} />
  <meta name="twitter:title" content={SLOP_META.title} />
  <meta name="twitter:description" content={SLOP_META.description} />
  {@html script(SLOP_APP_JSON_LD)}
  {@html faqJsonLd(FAQ)}
</svelte:head>

<ToolShell>
  <section class="hero">
    <h1 class="site-display">{SLOP_HERO.heading}</h1>
    <p class="lead">{SLOP_HERO.lead}</p>
    <SlopForm />
    <p class="fine">{SLOP_HERO.fine}</p>
  </section>

  <div class="box">
    <PixelField />
    <div class="inset"><SampleCard /></div>
  </div>

  <p class="note">{SLOP_NOTE}</p>

  <section class="block">
    <h2 class="site-display">what it looks for</h2>
    <SlopGrid />
    <details class="all" id="all-rules">
      <summary>{SLOP_ALL_RULES}</summary>
      {#each RULES_BY_GROUP as group (group.group)}
        <h3 class="group">{group.group}</h3>
        <p class="intro">{SLOP_GROUP_INTRO[group.group]}</p>
        <ul class="rules">
          {#each group.rules as rule (rule.id)}<li>{rule.title}</li>{/each}
        </ul>
      {/each}
    </details>
  </section>

  <DesignScoreSection />

  <section class="block">
    <h2 class="site-display">questions</h2>
    <Faq items={FAQ} />
  </section>

  <section class="block hero">
    <h2 class="site-display">fix them where they live</h2>
    <p class="lead">{SLOP_CTA.text}</p>
    <p class="cta"><a class="primary" href={SLOP_CTA.href} {...eventAttrs('download_click', { target: 'download_page', place: 'slop_checker' })}>{SLOP_CTA.label}</a></p>
  </section>
</ToolShell>

<style>
  .inset {
    position: relative;
    padding: 24px;
  }

  .note {
    margin: 28px 0 0;
    text-align: center;
    color: rgb(255 255 255 / 0.6);
  }

  .group {
    margin: 32px 0 6px;
    color: #c24a14;
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
    font-weight: 400;
  }

  .intro {
    margin: 0 0 12px;
    color: rgb(255 255 255 / 0.6);
  }

  .rules {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .rules li {
    padding: 6px 12px;
    border-radius: 999px;
    background: #17181c;
    font-size: 14px;
  }

  .cta {
    margin: 28px 0 0;
  }

  .all {
    margin-top: 28px;
    text-align: center;
  }

  .all summary {
    display: inline-block;
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 4px;
    color: rgb(255 255 255 / 0.8);
  }

  .all[open] summary {
    margin-bottom: 8px;
  }

  .all .rules {
    justify-content: center;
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

  @media (max-width: 809.98px) {
    .inset {
      padding: 12px;
    }
  }
</style>
