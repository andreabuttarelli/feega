<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Noted, Summary } from './swarm-engine';
  import { inkOf } from './swarm-look';
  import { Severity } from './swarm-scenario';
  import MoodSparks from './MoodSparks.svelte';
  import { aggregateOf } from '../swarm/verdict';
  import { reportMarkdown } from './swarm-report';

  type Props = { summary: Summary; onfix: (finding: Noted) => void; onclose: () => void; oncopy?: (text: string) => void; onfocus?: (id: string) => void };

  let { summary, onfix, onclose, oncopy = () => undefined, onfocus = () => undefined }: Props = $props();

  const passed = $derived(summary.personas.filter((p) => p.success).length);
  const all = $derived(aggregateOf(summary.personas.flatMap((p) => (p.verdict ? [p.verdict] : []))));
  let copied = $state(false);

  function copy() {
    oncopy(reportMarkdown(summary));
    copied = true;
    setTimeout(() => (copied = false), 1800);
  }
</script>

<aside class="panel" data-testid="swarm-panel" aria-label="UX test results">
  <header>
    <h3>UX test</h3>
    <span class="score" data-testid="swarm-score">{passed} of {summary.personas.length} got what they came for</span>
    <button type="button" class="copy" data-testid="swarm-copy" onclick={copy}>{copied ? 'Copied' : 'Copy report'}</button>
    <button type="button" class="close" aria-label="Close the results" onclick={onclose}><X size={14} strokeWidth={1.5} /></button>
  </header>
  {#if all.count > 0}
    <div class="aggregate" data-testid="swarm-aggregate">
      <span><b>{all.buy.yes}</b> yes <b>{all.buy.maybe}</b> maybe <b>{all.buy.no}</b> no<small>would buy</small></span>
      <span><b>{all.needFit}</b>/5<small>need fit</small></span>
      <span><b>{all.nps}</b>/10<small>NPS</small></span>
      {#if all.objection}<span class="objection"><b>{all.objection}</b><small>top objection</small></span>{/if}
    </div>
  {/if}
  <ul class="people">
    {#each summary.personas as row (row.persona.id)}
      <li data-testid="swarm-person" data-success={row.success}>
        <button type="button" class="avatar" data-testid="swarm-person-focus" aria-label={`Show ${row.persona.name} on the canvas`} style={`background:${row.persona.color};color:${inkOf(row.persona.color)}`} onclick={() => onfocus(row.persona.id)}>{row.persona.initial}</button>
        <span class="who"><b>{row.persona.name}</b><small>{row.persona.goal}</small></span>
        <span class="verdict" class:ok={row.success}>{row.success ? 'Done' : row.abandoned ? 'Gave up' : 'Stuck'}</span>
        <span class="said">{row.summary}</span>
        {#if row.timeline && row.timeline.length > 0}
          <span class="mood"><MoodSparks timeline={row.timeline} />{#if row.worst}<small data-testid="swarm-worst">Mood dropped most at {row.worst.url.split('?')[0]}, step {row.worst.step}</small>{/if}</span>
        {/if}
        {#if row.verdict}
          <blockquote class="quote" data-testid="swarm-quote">{row.verdict.quote}</blockquote>
          <span class="badges" data-testid="swarm-badges">
            <em>buy {row.verdict.wouldBuy}</em><em>{row.verdict.wouldSignUp ? 'would sign up' : 'would not sign up'}</em><em>fit {row.verdict.needFit}/5</em><em>trust {row.verdict.trust}/5</em>{#if row.verdict.price}<em>{row.verdict.price.reaction}</em>{/if}<em>NPS {row.verdict.nps}</em>
          </span>
        {/if}
      </li>
    {/each}
  </ul>
  {#if summary.findings.length > 0}
  <h4>Where they struggled</h4>
  <ul class="finds">
    {#each summary.findings as finding (finding.id)}
      <li data-testid="swarm-finding">
        <span class="avatar" style={`background:${finding.persona.color};color:${inkOf(finding.persona.color)}`}>{finding.persona.initial}</span>
        <span class="what"><span>{finding.note}</span><small>{finding.route}{finding.severity === Severity.Blocker ? ' · blocker' : ''}</small></span>
        <button type="button" class="fix" data-testid="swarm-fix" title="Write a prompt for the agent. Nothing is sent." onclick={() => onfix(finding)}>Fix with agent</button>
      </li>
    {/each}
  </ul>
  {/if}
</aside>

<style>
  .panel {
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    min-height: 32px;
  }

  h3 {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  h4 {
    margin: var(--ui-space-4) 0 var(--ui-space-2);
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .score {
    flex: 1;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .close {
    display: grid;
    place-items: center;
    width: var(--ui-hit);
    height: var(--ui-hit);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    margin: var(--ui-space-2) 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 22px 1fr auto;
    align-items: center;
    gap: 4px 10px;
  }

  .aggregate {
    display: grid;
    grid-template-columns: repeat(3, auto);
    justify-content: start;
    gap: var(--ui-space-2) var(--ui-space-4);
    padding: var(--ui-space-2);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .aggregate span {
    display: block;
    white-space: nowrap;
  }

  .aggregate small {
    display: block;
  }

  .aggregate .objection {
    grid-column: 1 / -1;
    white-space: normal;
  }

  .copy,
  .fix {
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    white-space: nowrap;
    cursor: pointer;
  }

  .copy:hover,
  .fix:hover {
    background: var(--ui-input-hover);
  }

  .fix {
    background: var(--ui-accent);
    color: #fff;
    font-weight: 600;
  }

  .fix:hover {
    background: var(--ui-accent);
  }

  .mood,
  .quote,
  .badges,
  .said {
    grid-column: 2 / 4;
  }

  .mood {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .quote {
    margin: 2px 0;
    padding-left: var(--ui-space-2);
    border-left: 2px solid var(--ui-divider);
    font-style: italic;
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .badges em {
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    font-style: normal;
    font-size: var(--ui-text-xs);
  }

  .said {
    color: var(--ui-text-2);
  }

  .who,
  .what {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  small {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .avatar {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    font-size: var(--ui-text-xs);
    font-weight: 700;
    cursor: pointer;
  }

  .verdict {
    padding: 2px 8px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-orange) 22%, transparent);
    color: var(--ui-orange);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .verdict.ok {
    background: color-mix(in srgb, var(--ui-accent) 22%, transparent);
    color: var(--ui-accent);
  }

  .finds li {
    align-items: start;
    padding-top: var(--ui-space-2);
    border-top: 1px solid var(--ui-divider);
  }
</style>
