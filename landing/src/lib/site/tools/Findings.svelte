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
    <h2 id={`group-${group.group.replace(/\s+/g, '-')}`}>{group.group}</h2>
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
    margin-top: 72px;
  }

  .intro {
    margin: 0 0 24px;
    opacity: 0.7;
  }

  ul {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .finding {
    padding: 22px 24px;
    border: 1px solid var(--site-line);
    border-radius: var(--ui-radius-md, 6px);
    background: #000;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .head h3 {
    margin: 0;
  }

  .chip,
  .count,
  .src,
  .fix span {
    font-family: 'Fragment Mono', monospace;
    font-size: 12px;
  }

  .chip {
    padding: 3px 8px;
    border-radius: 999px;
    background: #1f1f1f;
    color: #b4b1ab;
  }

  .sev-3 .chip {
    background: #ff5100;
    color: #000;
  }

  .sev-2 .chip {
    background: transparent;
    border: 1px solid #ff5100;
    color: #ff8a3d;
  }

  .count {
    color: #8a8780;
  }

  .quote {
    margin: 14px 0 10px;
    padding: 10px 12px;
    border-radius: var(--ui-radius-sm, 4px);
    background: #1f1f1f;
    font-family: 'Fragment Mono', monospace;
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .why,
  .fix {
    margin: 0 0 6px;
    max-width: 70ch;
  }

  .why {
    opacity: 0.8;
  }

  .fix span {
    margin-right: 6px;
    color: #8fb0ff;
  }

  .src {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    margin: 12px 0 0;
    color: #8a8780;
  }

  .src a {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
