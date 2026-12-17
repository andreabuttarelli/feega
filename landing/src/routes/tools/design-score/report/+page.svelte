<script lang="ts">
  import { Outcome } from '$lib/site/tools/slop/outcome';
  import { groupScores, humanScoreOf } from '$lib/site/tools/slop/score';
    import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import CountRing from '$lib/site/tools/design-score/CountRing.svelte';
  import Findings from '$lib/site/tools/Findings.svelte';
  import SlopForm from '$lib/site/tools/SlopForm.svelte';
  import ProviderRow from '$lib/site/tools/user-test/ProviderRow.svelte';
  import CommandField from '$lib/site/CommandField.svelte';
    import { DESIGN_SCORE_COMMAND, DESIGN_SCORE_HERO, DESIGN_SCORE_META, DESIGN_SCORE_PATH, DESIGN_SCORE_REPORT_PATH, INSTANT_HINT, INSTANT_LABEL, MEASURE_HEADING, MEASURE_LEAD, REVIEW_HEADING, REVIEW_LEAD, designScorePrompt } from '$lib/site/tools/design-score';
  import type { ReportData } from '$lib/site/tools/slop/load';

  let { data }: { data: ReportData } = $props();

  const result = $derived(data.result);
  const title = $derived(result.outcome === Outcome.Report ? `Design score for ${result.report.finalUrl} | Feega` : DESIGN_SCORE_META.title);
  const hitsOf = (findings: readonly { id: string }[]) => findings.map((finding) => ({ id: finding.id, snippets: ['x'] }));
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
    {@const hits = hitsOf(report.findings)}
    <section class="top">
      <div class="ring"><CountRing score={humanScoreOf(hits)} size={220} label="instant score" /></div>
      <div class="head">
        <h1 class="site-display">{report.band.label}</h1>
        <p class="lead">{report.band.line}</p>
        <p class="meta">{report.finalUrl}</p>
        <p class="tag">{INSTANT_LABEL}</p>
        <ul class="bars">
          {#each groupScores(hits) as group (group.group)}
            <li>
              <span>{group.group}</span>
              <i><u class:good={group.score >= 75} style:width="{group.score}%"></u></i>
              <b>{group.score}</b>
            </li>
          {/each}
        </ul>
        <p class="fine">{INSTANT_HINT}</p>
      </div>
    </section>

    <section class="block review" id="review">
      <h2>{REVIEW_HEADING}</h2>
      <div class="panel">
        <p class="lead">{REVIEW_LEAD}</p>
        <ProviderRow prompt={designScorePrompt(report.finalUrl)} place="design_score_report" />
      </div>
    </section>

    {#each report.notes as note (note)}<p class="note">{note}</p>{/each}

    {#if report.findings.length === 0}
      <p class="empty">No tells found. Nothing here reads as AI-made.</p>
    {:else}
      <Findings groups={report.groups} />
    {/if}

    <section class="block hero">
      <h2>{MEASURE_HEADING}</h2>
      <p class="lead">{MEASURE_LEAD}</p>
      <div class="command"><CommandField command={`${DESIGN_SCORE_COMMAND} ${new URL(report.finalUrl).hostname}`} /></div>
      <p class="actions"><a class="ghost" href={DESIGN_SCORE_PATH}>score another page</a></p>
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
  h2 {
    margin: 0 0 24px;
    font-size: clamp(32px, 8vw, 48px);
    font-weight: 600;
    letter-spacing: -0.04em;
    line-height: 1;
    text-align: left;
  }

  .hero h2 {
    text-align: center;
  }

  .top {
    display: grid;
    gap: 32px;
    justify-items: center;
    width: 100%;
    padding-top: 24px;
    text-align: center;
  }

  .head {
    display: grid;
    justify-items: center;
    width: 100%;
  }

  .bars {
    display: grid;
    gap: 12px;
    width: 100%;
    max-width: 460px;
    margin: 28px 0 0;
    padding: 0;
    list-style: none;
  }

  .bars li {
    display: grid;
    grid-template-columns: 96px 1fr 32px;
    align-items: center;
    gap: 14px;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    text-align: left;
  }

  .bars i {
    height: 8px;
    border-radius: 4px;
    background: #22252d;
  }

  .bars u {
    display: block;
    height: 100%;
    border-radius: 4px;
    background: #ff5100;
  }

  .bars u.good {
    background: #2f6bff;
  }

  .bars b {
    font-weight: 500;
    text-align: right;
  }

  .head :global(h1.site-display) {
    margin: 0;
  }

  .meta {
    margin: 10px 0 0;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    color: rgb(255 255 255 / 0.55);
    overflow-wrap: anywhere;
  }

  .tag {
    margin: 14px 0 0;
    padding: 2px 10px;
    border-radius: 999px;
    background: #17181c;
    color: #2f6bff;
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
  }

  .review {
    margin-top: 96px;
  }

  .panel {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 40px 24px 36px;
    border-radius: 16px;
    background: #0d0d0d;
    text-align: center;
  }

  .panel .lead {
    max-width: 560px;
    margin: 0;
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

  .command {
    width: 100%;
    max-width: 340px;
    margin-top: 24px;
    font-size: 14px;
  }

  .actions {
    margin: 28px 0 0;
  }

  @media (min-width: 810px) {
  }
</style>
