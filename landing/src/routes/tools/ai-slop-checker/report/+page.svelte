<script lang="ts">
  import { page } from '$app/state';
  import { Outcome } from '$lib/site/tools/slop/outcome';
  import ToolShell from '$lib/site/tools/ToolShell.svelte';
  import Dial from '$lib/site/tools/Dial.svelte';
  import Findings from '$lib/site/tools/Findings.svelte';
  import SlopForm from '$lib/site/tools/SlopForm.svelte';
  import { SLOP_CTA, SLOP_HERO, SLOP_META, SLOP_PATH } from '$lib/site/tools';
  import { eventAttrs } from '$lib/site/analytics/attrs';
  import type { ReportData } from '$lib/site/tools/slop/load';

  let { data }: { data: ReportData } = $props();

  const result = $derived(data.result);
  const score = $derived(result.outcome === Outcome.Report ? result.report.score : 0);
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
  <p class="eyebrow">{SLOP_HERO.heading}</p>

  {#if result.outcome === Outcome.Report}
    {@const report = result.report}
    <div class="top">
      <Dial score={report.score} label={report.band.label} />
      <div class="summary">
        <h1>{report.band.label}</h1>
        <p class="lead">{report.band.line}</p>
        <p class="meta">{report.finalUrl}</p>
        <p class="meta">{report.findings.length} {report.findings.length === 1 ? 'rule' : 'rules'} fired, {report.stats.stylesheets} {report.stats.stylesheets === 1 ? 'stylesheet' : 'stylesheets'} read</p>
        <div class="actions">
          <button class="ghost" type="button" onclick={copyLink}>{copied ? 'link copied' : 'copy share link'}</button>
          <a class="ghost" href={SLOP_PATH}>check another page</a>
        </div>
      </div>
    </div>

    {#each report.notes as note (note)}<p class="note">{note}</p>{/each}

    {#if report.findings.length === 0}
      <p class="empty">No tells found. Nothing here reads as AI-made.</p>
    {:else}
      <Findings groups={report.groups} />
    {/if}

    <section class="block cta">
      <p>{SLOP_CTA.text}</p>
      <a class="primary" href={SLOP_CTA.href} {...eventAttrs('download_click', { target: 'download_page', place: 'slop_report' })}>{SLOP_CTA.label}</a>
    </section>
  {:else if result.outcome === Outcome.Refused}
    <h1>that page could not be checked</h1>
    <p class="lead">{result.message}</p>
    <SlopForm value={data.target} />
  {:else if result.outcome === Outcome.Limited}
    <h1>slow down a little</h1>
    <p class="lead">That is a lot of checks in a short time. Try again in {result.retryAfterSec} seconds.</p>
    <SlopForm value={data.target} />
  {/if}
</ToolShell>

<style>
  .top {
    display: grid;
    gap: 28px;
    justify-items: start;
    align-items: center;
  }

  .summary h1 {
    max-width: 14ch;
  }

  .meta {
    margin: 0 0 4px;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    color: #b4b1ab;
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 20px;
  }

  .note {
    max-width: 640px;
    margin: 32px 0 0;
    padding-left: 14px;
    border-left: 2px solid #ff5100;
    opacity: 0.85;
  }

  .empty {
    margin: 56px 0 0;
    font-size: 22px;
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
    .top {
      grid-template-columns: auto 1fr;
      gap: 48px;
    }
  }
</style>
