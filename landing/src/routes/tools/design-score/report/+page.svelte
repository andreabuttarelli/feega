<script lang="ts">
  import { Outcome } from '$lib/site/tools/slop/outcome';
  import { groupScores, humanScoreOf } from '$lib/site/tools/slop/score';
  import { Scale } from '$lib/site/tools/scale';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import Dial from '$lib/site/tools/Dial.svelte';
  import Findings from '$lib/site/tools/Findings.svelte';
  import SlopForm from '$lib/site/tools/SlopForm.svelte';
  import ProviderRow from '$lib/site/tools/user-test/ProviderRow.svelte';
  import CommandField from '$lib/site/CommandField.svelte';
  import PixelField from '$lib/site/home/PixelField.svelte';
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
    <section class="hero top">
      <div class="bg" aria-hidden="true"><PixelField /></div>
      <Dial score={humanScoreOf(hits)} label={report.band.label} scale={Scale.Instant} />
      <h1 class="site-display">{report.band.label}</h1>
      <p class="lead">{report.band.line}</p>
      <p class="meta">{report.finalUrl}</p>
      <p class="tag">{INSTANT_LABEL}</p>
      <p class="fine">{INSTANT_HINT}</p>
    </section>

    <section class="block review" id="review">
      <h2>{REVIEW_HEADING}</h2>
      <div class="panel">
        <p class="lead">{REVIEW_LEAD}</p>
        <ProviderRow prompt={designScorePrompt(report.finalUrl)} place="design_score_report" />
      </div>
    </section>

    {#each report.notes as note (note)}<p class="note">{note}</p>{/each}

    <section class="block">
      <h2>by group</h2>
      <ul class="groups">
        {#each groupScores(hits) as group (group.group)}
          <li class="card">
            <span class="num" class:good={group.score >= 75}>{group.score}</span>
            <span class="name">{group.group}</span>
          </li>
        {/each}
      </ul>
    </section>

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

  .top :global(h1.site-display) {
    margin-top: 28px;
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

  .groups {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .card {
    display: grid;
    gap: 6px;
    padding: 28px;
    border-radius: 14px;
    background: #0d0d0d;
  }

  .num {
    font-size: 64px;
    font-weight: 600;
    letter-spacing: -0.05em;
    line-height: 1;
    color: #ff5100;
  }

  .num.good {
    color: #2f6bff;
  }

  .name {
    color: rgb(255 255 255 / 0.65);
    font-family: 'Fragment Mono', monospace;
    font-size: 14px;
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
    .groups {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
</style>
