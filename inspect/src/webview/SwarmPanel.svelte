<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Noted, Summary } from './swarm-engine';
  import { inkOf } from './swarm-look';
  import { Severity } from './swarm-scenario';

  type Props = { summary: Summary; onfix: (finding: Noted) => void; onclose: () => void };

  let { summary, onfix, onclose }: Props = $props();

  const passed = $derived(summary.personas.filter((p) => p.success).length);
</script>

<aside class="panel" data-testid="swarm-panel" aria-label="UX test results">
  <header>
    <h3>UX test</h3>
    <span class="score" data-testid="swarm-score">{passed} of {summary.personas.length} got what they came for</span>
    <button type="button" class="close" aria-label="Close the results" onclick={onclose}><X size={14} strokeWidth={1.5} /></button>
  </header>
  <ul class="people">
    {#each summary.personas as row (row.persona.id)}
      <li data-testid="swarm-person" data-success={row.success}>
        <span class="avatar" style={`background:${row.persona.color};color:${inkOf(row.persona.color)}`}>{row.persona.initial}</span>
        <span class="who"><b>{row.persona.name}</b><small>{row.persona.goal}</small></span>
        <span class="verdict" class:ok={row.success}>{row.success ? 'Done' : 'Stuck'}</span>
        <span class="said">{row.summary}</span>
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
