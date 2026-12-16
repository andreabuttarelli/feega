<script lang="ts">
  import { FIGMA_SITES_CTA, FIGMA_SITES_FAQ, FIGMA_SITES_HERO, FIGMA_SITES_KEPT, FIGMA_SITES_META, FIGMA_SITES_STEPS, IMPORT_COMMAND, IMPORT_SHIPPED } from '$lib/site/figma-sites';
  import { AGENCIES_PATH } from '$lib/site/agencies';
  import { DOWNLOAD_PATH } from '$lib/site/links';
  import { faqJsonLd } from '$lib/site/structured-data';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import CommandField from '$lib/site/CommandField.svelte';
  import PricingFaq from '$lib/site/pricing/PricingFaq.svelte';
  import MoveIllustration from '$lib/site/figma-sites/MoveIllustration.svelte';
  import NotifyForm from '$lib/site/figma-sites/NotifyForm.svelte';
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

<div class="raised">
  <main class="page site-wide">
    <section class="hero">
      <p class="eyebrow">import from figma sites</p>
      <h1>{FIGMA_SITES_HERO.heading}</h1>
      <p class="lead">{FIGMA_SITES_HERO.lead}</p>
      <div class="cta-slot">
        {#if IMPORT_SHIPPED}
          <div class="command"><CommandField command={IMPORT_COMMAND} /></div>
        {:else}
          <NotifyForm />
        {/if}
      </div>
      <div class="art"><MoveIllustration /></div>
    </section>

    <section class="block">
      <h2>how it works</h2>
      <ol class="steps">
        {#each FIGMA_SITES_STEPS as step, i (step.title)}
          <li>
            <span class="num">{i + 1}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        {/each}
      </ol>
    </section>

    <section class="block">
      <h2>{FIGMA_SITES_KEPT.heading}</h2>
      <ul class="notes">
        {#each FIGMA_SITES_KEPT.items as item (item)}<li>{item}</li>{/each}
      </ul>
      <p class="note">Building for clients? <a href={AGENCIES_PATH}>Feega for agencies →</a></p>
    </section>

    <PricingFaq items={FIGMA_SITES_FAQ} heading="questions about the import" />

    <section class="cta">
      <h2>{FIGMA_SITES_CTA.heading}</h2>
      <p class="sub">{IMPORT_SHIPPED ? FIGMA_SITES_CTA.ready : FIGMA_SITES_CTA.waiting}</p>
      {#if IMPORT_SHIPPED}
        <div class="command"><CommandField command={IMPORT_COMMAND} /></div>
      {:else}
        <NotifyForm />
      {/if}
      <p class="note"><a href={DOWNLOAD_PATH} {...eventAttrs('download_click', { target: 'download_page', place: 'figma_sites_cta' })}>download the editor meanwhile</a></p>
    </section>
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

  a {
    color: inherit;
  }

  .eyebrow {
    margin: 0 0 16px;
    font-family: 'DM Mono', monospace;
    font-size: 13px;
    color: #ff5100;
  }

  h1 {
    margin: 0;
    max-width: 16ch;
    font-size: 56px;
    font-weight: 600;
    line-height: 0.98;
    letter-spacing: -0.05em;
  }

  h2 {
    margin: 0 0 20px;
    font-size: 36px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.045em;
  }

  h3 {
    margin: 0 0 8px;
    font-size: 22px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .lead {
    max-width: 640px;
    margin: 24px 0 28px;
    font-size: 20px;
    line-height: 1.35;
    opacity: 0.75;
  }

  .sub {
    max-width: 640px;
    margin: 0 auto 28px;
    font-size: 18px;
    opacity: 0.7;
  }

  .cta-slot {
    max-width: 520px;
    margin-bottom: 56px;
  }

  .cta-slot :global(form) {
    justify-content: flex-start;
  }

  .art {
    padding: 24px;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
  }

  .block {
    margin-top: 112px;
  }

  .steps {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .steps li {
    padding: 24px;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
  }

  .steps p {
    margin: 0;
    opacity: 0.75;
  }

  .num {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    margin-bottom: 14px;
    border-radius: 999px;
    background: #2f6bff;
    color: #fff;
    font-size: 14px;
  }

  .notes {
    display: grid;
    gap: 8px;
    max-width: 640px;
    margin: 0;
    padding: 0 0 0 20px;
    opacity: 0.8;
  }

  .note {
    max-width: 640px;
    margin: 24px 0 0;
    opacity: 0.7;
  }

  .note a {
    color: #8fb0ff;
  }

  .cta {
    margin-top: 112px;
    text-align: center;
  }

  .cta .note {
    margin-inline: auto;
  }

  .command {
    max-width: 320px;
    margin: 0 auto;
  }

  @media (min-width: 810px) {
    .page {
      padding: 160px 0 var(--site-section);
      font-size: 18px;
    }

    h1 {
      max-width: 14ch;
      font-size: 96px;
    }

    h2 {
      font-size: 56px;
    }

    .lead {
      font-size: 26px;
    }

    .steps {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
