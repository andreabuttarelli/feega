<script lang="ts">
  import { page } from '$app/state';
  import { Outcome } from '$lib/site/tools/slop/outcome';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import CountRing from '$lib/site/tools/design-score/CountRing.svelte';
  import WeightsDonut from '$lib/site/tools/design-score/WeightsDonut.svelte';
  import ProviderRow from '$lib/site/tools/user-test/ProviderRow.svelte';
  import CommandField from '$lib/site/CommandField.svelte';
  import { DESIGN_SCORE_COMMAND, INSTANT_HINT, REVIEW_HEADING, REVIEW_LEAD, CATEGORIES_HEADING, MEASURE_LEAD, designScorePrompt } from '$lib/site/tools/design-score';
  import { groupScores, humanScoreOf } from '$lib/site/tools/slop/score';
  import Findings from '$lib/site/tools/Findings.svelte';
  import SlopForm from '$lib/site/tools/SlopForm.svelte';
  import { SLOP_CTA, SLOP_HERO, SLOP_META, SLOP_PATH } from '$lib/site/tools';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import type { ReportData } from '$lib/site/tools/slop/load';

  let { data }: { data: ReportData } = $props();

  const result = $derived(data.result);
  const score = $derived(result.outcome === Outcome.Report ? result.report.score : 0);
  const hitsOf = (findings: readonly { id: string }[]) => findings.map((finding) => ({ id: finding.id, snippets: ['x'] }));
  const title = $derived(result.outcome === Outcome.Report ? `AI slop score ${score} out of 100 | Feega` : SLOP_META.title);
  const description = $derived(result.outcome === Outcome.Report ? `This page scored ${score} out of 100 on the Feega AI slop checker.` : SLOP_META.description);

  let copied = $state(false);

  async function copyLink() {
    await navigator.clipboard.writeText(page.url.href);
    copied = true;
  }
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <meta name="twitter:title" content={title} />
  <meta name="twitter:description" content={description} />
</svelte:head>

<ToolShell>
  {#if result.outcome === Outcome.Report}
    {@const report = result.report}
    {@const hits = hitsOf(report.findings)}
    <section class="hero">
      <div class="scores">
        <CountRing score={humanScoreOf(hits)} size={220} label="ai slop score" />
        <ul class="bars">
          {#each groupScores(hits) as group (group.group)}
            <li>
              <span>{group.group}</span>
              <i><u class:good={group.score >= 75} style:width="{group.score}%"></u></i>
              <b>{group.score}</b>
            </li>
          {/each}
        </ul>
      </div>
      <h1 class="site-display">{report.band.label}</h1>
      <p class="lead">{report.band.line}</p>
      <p class="meta">{report.finalUrl}</p>
      <p class="meta">{report.findings.length} {report.findings.length === 1 ? 'rule' : 'rules'} fired, {report.stats.stylesheets} {report.stats.stylesheets === 1 ? 'stylesheet' : 'stylesheets'} read</p>
      <p class="fine">{INSTANT_HINT}</p>
      <div class="actions">
        <button class="ghost" type="button" onclick={copyLink}>{copied ? 'link copied' : 'copy share link'}</button>
        <a class="ghost" href={SLOP_PATH}>check another page</a>
      </div>
    </section>

    <section class="block review" id="review">
      <h2 class="site-display">{REVIEW_HEADING}</h2>
      <p class="lead">{REVIEW_LEAD}</p>
      <ProviderRow prompt={designScorePrompt(report.finalUrl)} place="slop_report" />
    </section>

    {#each report.notes as note (note)}<p class="note">{note}</p>{/each}

    {#if report.findings.length === 0}
      <p class="empty">No tells found. Nothing here reads as AI-made.</p>
    {:else}
      <Findings groups={report.groups} />
    {/if}

    <section class="block hero">
      <h2 class="site-display">{CATEGORIES_HEADING}</h2>
      <WeightsDonut />
    </section>

    <section class="block hero">
      <h2 class="site-display">measure the full design score</h2>
      <p class="lead">{MEASURE_LEAD}</p>
      <div class="command"><CommandField command={`${DESIGN_SCORE_COMMAND} ${new URL(report.finalUrl).hostname}`} /></div>
    </section>

    <section class="block hero">
      <h2 class="site-display">fix them where they live</h2>
      <p class="lead">{SLOP_CTA.text}</p>
      <p class="cta"><a class="primary" href={SLOP_CTA.href} {...eventAttrs('download_click', { target: 'download_page', place: 'slop_report' })}>{SLOP_CTA.label}</a></p>
    </section>
  {:else if result.outcome === Outcome.Refused}
    <section class="hero">
      <h1 class="site-display">that page could not be checked</h1>
      <p class="lead">{result.message}</p>
      <SlopForm value={data.target} />
    </section>
  {:else if result.outcome === Outcome.Limited}
    <section class="hero">
      <h1 class="site-display">slow down a little</h1>
      <p class="lead">That is a lot of checks in a short time. Try again in {result.retryAfterSec} seconds.</p>
      <SlopForm value={data.target} />
    </section>
  {/if}
</ToolShell>

<style>
  .scores {
    display: grid;
    gap: 28px;
    justify-items: center;
    width: 100%;
  }

  .bars {
    display: grid;
    gap: 12px;
    width: 100%;
    max-width: 420px;
    margin: 0;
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

  .review {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: 96px;
  }

  .command {
    width: 100%;
    max-width: 340px;
    margin-top: 24px;
    font-size: 14px;
  }

  @media (min-width: 810px) {
    .scores {
      grid-template-columns: auto 1fr;
      justify-items: start;
      gap: 56px;
      max-width: 720px;
      margin: 0 auto;
    }
  }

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

  .cta {
    margin: 28px 0 0;
  }
</style>
