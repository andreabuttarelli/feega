<script lang="ts">
  import { Severity } from './slop/rules';
  import { SLOP_GROUP_INTRO } from './index';
  import type { Grouped } from './slop/score';

  let { groups }: { groups: readonly Grouped[] } = $props();

  const SEVERITY_LABEL: Readonly<Record<Severity, string>> = {
    [Severity.Blocker]: 'blocker',
    [Severity.Major]: 'major',
    [Severity.Minor]: 'minor'
  };
</script>

{#each groups as group (group.group)}
  <section class="group" aria-labelledby={`group-${group.group.replace(/\s+/g, '-')}`}>
    <h2 class="site-display" id={`group-${group.group.replace(/\s+/g, '-')}`}>{group.group}</h2>
    <p class="intro">{SLOP_GROUP_INTRO[group.group]}</p>

    <ul>
      {#each group.findings as finding (finding.id)}
        <li class={`finding sev-${finding.severity}`}>
          <div class="head">
            <span class="chip">{SEVERITY_LABEL[finding.severity]}</span>
            <h3>{finding.title}</h3>
            {#if finding.count > 1}<span class="count">{finding.count} times</span>{/if}
          </div>
          <p class="quote">{finding.quote}</p>
          <p class="why">{finding.why}</p>
          <p class="fix"><span>fix</span> {finding.fix}</p>
          <p class="src">
            <span>{finding.catalog}</span>
            {#each finding.sources as source (source.key)}
              <a href={source.url} rel="noopener">{source.label}</a>
            {/each}
          </p>
        </li>
      {/each}
    </ul>
  </section>
{/each}

<style>
  .group {
    margin-top: 88px;
  }

  .intro {
    margin: 0 0 24px;
    color: rgb(255 255 255 / 0.6);
  }

  ul {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .finding {
    padding: 18px 20px;
    border-radius: 12px;
    background: #0d0d0d;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .head h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 500;
  }

  .chip,
  .count,
  .src,
  .fix span {
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
  }

  .chip {
    padding: 2px 8px;
    border-radius: 999px;
    background: #22252d;
    color: rgb(255 255 255 / 0.7);
  }

  .sev-3 .chip {
    background: #c24a14;
    color: #fff;
  }

  .sev-2 .chip {
    background: #7a3418;
    color: #ffd9c4;
  }

  .count {
    color: rgb(255 255 255 / 0.45);
  }

  .quote {
    margin: 12px 0 8px;
    padding: 8px 10px;
    border-radius: 6px;
    background: #17181c;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .why,
  .fix {
    margin: 0 0 4px;
    max-width: 70ch;
    font-size: 15px;
    line-height: 1.5;
  }

  .why {
    color: rgb(255 255 255 / 0.65);
  }

  .fix span {
    margin-right: 6px;
    color: #c24a14;
  }

  .src {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    margin: 10px 0 0;
    color: rgb(255 255 255 / 0.4);
  }

  .src a {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
