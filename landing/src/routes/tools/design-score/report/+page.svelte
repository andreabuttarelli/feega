
<script lang="ts">
  import { Outcome } from '$lib/site/tools/slop/outcome';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import Dial from '$lib/site/tools/Dial.svelte';
  import Findings from '$lib/site/tools/Findings.svelte';
  import SlopForm from '$lib/site/tools/SlopForm.svelte';
  import ProviderRow from '$lib/site/tools/user-test/ProviderRow.svelte';
  import { DESIGN_SCORE_CTA, DESIGN_SCORE_HERO, DESIGN_SCORE_META, DESIGN_SCORE_PATH, DESIGN_SCORE_REPORT_PATH, REVIEW_HEADING, REVIEW_LEAD, designScorePrompt } from '$lib/site/tools/design-score';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import type { ReportData } from '$lib/site/tools/slop/load';

  let { data }: { data: ReportData } = $props();

  const result = $derived(data.result);
  const score = $derived(result.outcome === Outcome.Report ? result.report.score : 0);
  const title = $derived(result.outcome === Outcome.Report ? `Design score for ${result.report.finalUrl} | Feega` : DESIGN_SCORE_META.title);
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={DESIGN_SCORE_META.description} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={DESIGN_SCORE_META.description} />
  <meta name="twitter:title" content={title} />
  <meta name="twitter:description" content={DESIGN_SCORE_META.description} />
</svelte:head>

<ToolShell>
  {#if result.outcome === Outcome.Report}
    {@const report = result.report}
    <section class="hero">
      <Dial {score} label={report.band.label} />
      <h1 class="site-display">{report.band.label}</h1>
      <p class="lead">{report.band.line}</p>
      <p class="meta">{report.finalUrl}</p>
      <p class="meta">instant check: {report.findings.length} {report.findings.length === 1 ? 'rule' : 'rules'} fired, a lower slop score is better</p>
      <div class="actions">
        <a class="ghost" href={DESIGN_SCORE_PATH}>score another page</a>
      </div>
    </section>

    {#each report.notes as note (note)}<p class="note">{note}</p>{/each}

    {#if report.findings.length === 0}
      <p class="empty">No tells found. Nothing here reads as AI-made.</p>
    {:else}
      <Findings groups={report.groups} />
    {/if}

    <section class="block hero review" id="review">
      <h2 class="site-display">{REVIEW_HEADING}</h2>
      <p class="lead">{REVIEW_LEAD}</p>
      <ProviderRow prompt={designScorePrompt(report.finalUrl)} place="design_score_report" />
    </section>

    <section class="block hero">
      <h2 class="site-display">{DESIGN_SCORE_CTA.heading}</h2>
      <p class="lead">{DESIGN_SCORE_CTA.lead}</p>
      <p class="cta"><a class="primary" href={DESIGN_SCORE_CTA.href} {...eventAttrs('download_click', { target: 'download_page', place: 'design_score_report' })}>{DESIGN_SCORE_CTA.label}</a></p>
    </section>
  {:else if result.outcome === Outcome.Refused}
    <section class="hero">
      <h1 class="site-display">that page could not be checked</h1>
      <p class="lead">{result.message}</p>
      <SlopForm value={data.target} action={DESIGN_SCORE_REPORT_PATH} button={DESIGN_SCORE_HERO.button} />
    </section>
  {:else if result.outcome === Outcome.Limited}
    <section class="hero">
      <h1 class="site-display">slow down a little</h1>
      <p class="lead">That is a lot of checks in a short time. Try again in {result.retryAfterSec} seconds.</p>
      <SlopForm value={data.target} action={DESIGN_SCORE_REPORT_PATH} button={DESIGN_SCORE_HERO.button} />
    </section>
  {/if}
</ToolShell>

<style>
  .hero :global(h1.site-display) {
    margin-top: 28px;
  }

  .meta {
    margin: 10px 0 0;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    color: rgb(255 255 255 / 0.55);
    overflow-wrap: anywhere;
  }

  .meta + .meta {
    margin-top: 2px;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    margin-top: 24px;
  }

  .note {
    max-width: 640px;
    margin: 40px auto 0;
    text-align: center;
    color: rgb(255 255 255 / 0.65);
  }

  .empty {
    margin: 64px 0 0;
    text-align: center;
    font-size: 20px;
  }

  .review {
    margin-top: 96px;
  }

  .cta {
    margin: 28px 0 0;
  }
</style>
