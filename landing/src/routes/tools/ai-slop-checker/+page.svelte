<script lang="ts">
  import { RULES_BY_GROUP, SLOP_APP_JSON_LD, SLOP_CTA, SLOP_FAQ, SLOP_GROUP_INTRO, SLOP_HERO, SLOP_META, SLOP_STEPS } from '$lib/site/tools';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import SlopForm from '$lib/site/tools/SlopForm.svelte';
  import Faq from '$lib/site/alternatives/Faq.svelte';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import { faqJsonLd, script } from '$lib/site/structured-data';
</script>

<svelte:head>
  <title>{SLOP_META.title}</title>
  <meta name="description" content={SLOP_META.description} />
  <meta property="og:title" content={SLOP_META.title} />
  <meta property="og:description" content={SLOP_META.description} />
  <meta name="twitter:title" content={SLOP_META.title} />
  <meta name="twitter:description" content={SLOP_META.description} />
  {@html script(SLOP_APP_JSON_LD)}
  {@html faqJsonLd(SLOP_FAQ)}
</svelte:head>

<ToolShell>
  <p class="eyebrow">{SLOP_HERO.eyebrow}</p>
  <h1>{SLOP_HERO.heading}</h1>
  <p class="lead">{SLOP_HERO.lead}</p>
  <SlopForm />
  <p class="fine">{SLOP_HERO.fine}</p>

  <section class="block">
    <h2>how it works</h2>
    <ol class="steps">
      {#each SLOP_STEPS as step, i (step.title)}
        <li>
          <span class="num">{i + 1}</span>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
        </li>
      {/each}
    </ol>
  </section>

  <section class="block">
    <h2>what it looks for</h2>
    {#each RULES_BY_GROUP as group (group.group)}
      <h3 class="group">{group.group}</h3>
      <p class="intro">{SLOP_GROUP_INTRO[group.group]}</p>
      <ul class="rules">
        {#each group.rules as rule (rule.id)}<li>{rule.title}</li>{/each}
      </ul>
    {/each}
  </section>

  <section class="block">
    <h2>questions</h2>
    <Faq items={SLOP_FAQ} />
  </section>

  <section class="block cta">
    <p>{SLOP_CTA.text}</p>
    <a class="primary" href={SLOP_CTA.href} {...eventAttrs('download_click', { target: 'download_page', place: 'slop_checker' })}>{SLOP_CTA.label}</a>
  </section>
</ToolShell>

<style>
  .fine {
    margin: 14px 0 0;
    font-size: 14px;
    opacity: 0.6;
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

  .group {
    margin: 32px 0 6px;
    color: #ff7a33;
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
    font-weight: 400;
    letter-spacing: 0;
  }

  .intro {
    margin: 0 0 12px;
    opacity: 0.7;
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
    border: 1px solid var(--site-line);
    border-radius: 999px;
    background: #000;
    font-size: 14px;
  }

  .cta {
    display: grid;
    justify-items: start;
    gap: 20px;
    padding: 32px 28px;
    border-radius: var(--ui-radius-md, 6px);
    background: #2f6bff;
    color: #fff;
  }

  .cta p {
    max-width: 640px;
    margin: 0;
    font-size: 22px;
    line-height: 1.3;
  }

  .cta :global(.primary) {
    background: #fff;
    color: #000;
  }

  @media (min-width: 810px) {
    .steps {
      grid-template-columns: repeat(3, 1fr);
    }
  }
</style>
