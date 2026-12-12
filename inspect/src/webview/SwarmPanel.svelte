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
</aside>

<style>
  .panel {
    position: absolute;
    top: 16px;
    right: 16px;
    z-index: 40;
    width: 360px;
    max-height: calc(100% - 96px);
    overflow: auto;
    padding: 14px 14px 12px;
    border: 1px solid var(--ui-border, #fff2);
    border-radius: var(--ui-radius-lg, 14px);
    background: var(--ui-bg-raised, var(--ui-bg, #11162b));
    color: var(--ui-text);
    box-shadow: 0 18px 50px #0008;
    font-size: var(--ui-text-sm, 12px);
    animation: rise 0.5s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  header {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }

  h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 650;
  }

  h4 {
    margin: 14px 0 6px;
    color: var(--ui-text-2);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .score {
    flex: 1;
    color: var(--ui-text-2);
  }

  .close {
    display: grid;
    place-items: center;
    padding: 4px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 10px 0 0;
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
    grid-template-columns: repeat(3, auto) 1fr;
    gap: 10px 16px;
    margin-top: 10px;
    padding: 8px 10px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--ui-text) 6%, transparent);
  }

  .aggregate span {
    display: block;
    white-space: nowrap;
  }

  .aggregate small {
    display: block;
  }

  .aggregate .objection {
    white-space: normal;
  }

  .copy {
    padding: 3px 10px;
    border: 1px solid var(--ui-border, #fff3);
    border-radius: 999px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .mood,
  .quote,
  .badges {
    grid-column: 2 / 4;
  }

  .mood {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .quote {
    margin: 2px 0;
    padding-left: 10px;
    border-left: 2px solid var(--ui-border, #fff3);
    font-style: italic;
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .badges em {
    padding: 1px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ui-text) 8%, transparent);
    font-style: normal;
    font-size: 11px;
  }

  .said {
    grid-column: 2 / 4;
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
  }

  .avatar {
    border: 0;
    padding: 0;
    cursor: pointer;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    font-size: 11px;
    font-weight: 700;
  }

  .verdict {
    padding: 2px 9px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ui-orange, #ff6a1a) 22%, transparent);
    color: var(--ui-orange, #ff6a1a);
    font-size: 11px;
    font-weight: 600;
  }

  .verdict.ok {
    background: color-mix(in srgb, #2f6bff 22%, transparent);
    color: #7fa2ff;
  }

  .finds li {
    align-items: start;
    padding-top: 8px;
    border-top: 1px solid var(--ui-border, #fff1);
  }

  .fix {
    padding: 4px 10px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-accent, #2f6bff);
    color: #fff;
    font: inherit;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
</style>
