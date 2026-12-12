<script lang="ts">
  import { dock as shared } from './swarm-dock.svelte';
  import { RunPhase } from './swarm-run.svelte';
  import { METER_COLOR, inkOf, moodTitle } from './swarm-look';
  import { METERS } from '../swarm/mood';
  import { PilotKind } from './swarm-setup';
  import { DEMO_ROWS, EXAMPLE_PROMPT } from './swarm-prompt';
  import SwarmPanel from './SwarmPanel.svelte';

  type Props = { dock?: typeof shared };

  let { dock = shared }: Props = $props();

  const source = $derived(dock.source);
  const working = $derived(source?.phase === RunPhase.Preparing || source?.phase === RunPhase.Running);
  const when = (at: number) => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const copy = (text: string) => void navigator.clipboard.writeText(text);

  function copyReport() {
    const reply = dock.report();
    if (reply.ok && reply.report) {
      copy(reply.report);
    }
  }
</script>

<div class="agents" data-testid="swarm-tests">
  {#if source && working}
    <ul class="live">
      {#each source.cursors as cursor (cursor.persona.id)}
        <li data-testid="swarm-live-person">
          <button type="button" class="avatar" aria-label={`Show ${cursor.persona.name} on the canvas`} style={`background:${cursor.persona.color};color:${inkOf(cursor.persona.color)}`} onclick={() => source.focus(cursor.persona.id)}>{cursor.persona.initial}</button>
          <span class="who"><b>{cursor.persona.name}</b><small>{cursor.persona.goal}</small></span>
          {#if cursor.mood}<span class="meters" title={moodTitle(cursor.mood)}>{#each METERS as meter (meter)}<i style={`height:${Math.max(2, Math.round((cursor.mood[meter] / 100) * 14))}px;background:${METER_COLOR[meter]}`} data-meter={meter}></i>{/each}</span>{/if}
          {#if cursor.crumbs && cursor.crumbs.length > 0}<small class="crumbs">{cursor.crumbs.join(' › ')}</small>{/if}
        </li>
      {/each}
    </ul>
    <button type="button" class="quiet" data-testid="swarm-stop" onclick={() => dock.stop()}>Stop test</button>
  {:else if source && source.phase === RunPhase.Done && source.summary}
    <SwarmPanel summary={source.summary} onfix={source.fix} onclose={() => dock.stop()} oncopy={copyReport} onfocus={source.focus} />
  {:else}
    <section class="empty" data-testid="swarm-empty">
      <p>Ask your agent to test your app with a few personas</p>
      <button type="button" class="quiet" data-testid="swarm-copy-prompt" onclick={() => copy(EXAMPLE_PROMPT)}>Copy prompt</button>
      {#if source}
        <button type="button" class="quiet" data-testid="swarm-start-demo" title="Run with a built-in demo pilot, no coding agent needed" onclick={() => dock.start(DEMO_ROWS, source.routes[0] ?? '/', PilotKind.Demo)}>Try without agent</button>
        {#if source.canReplay}<button type="button" class="quiet" data-testid="swarm-replay" onclick={source.replay}>Replay saved test</button>{/if}
      {:else}
        <small data-testid="swarm-no-canvas">Open Flows to see the test on the canvas.</small>
      {/if}
    </section>
  {/if}
  {#if dock.runs.length > 0 && !working}
    <h4>Past runs</h4>
    <ul class="past">
      {#each dock.runs as run (run.at)}
        <li data-testid="swarm-past-run">
          <details>
            <summary><span>{when(run.at)}</span><span class="names">{run.names.join(', ')}</span><span class="buy">{run.yes} of {run.total} would buy</span></summary>
            <pre>{run.report}</pre>
            <button type="button" class="quiet" data-testid="swarm-past-copy" onclick={() => copy(run.report)}>Copy report</button>
          </details>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .agents {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4);
    padding: 8px 12px 16px;
    font-size: var(--ui-text-sm);
  }

  .empty {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
  }

  .empty p {
    margin: 0 0 var(--ui-space-2);
    color: var(--ui-text-2);
  }

  h4 {
    margin: var(--ui-space-4) 0 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .past {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .past li {
    display: block;
    border-top: 1px solid var(--ui-divider);
  }

  summary {
    display: flex;
    flex-wrap: wrap;
    gap: 2px var(--ui-space-2);
    padding: var(--ui-space-2) 0;
    cursor: pointer;
  }

  .names,
  .buy {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  pre {
    max-height: 240px;
    margin: 0 0 var(--ui-space-2);
    padding: var(--ui-space-2);
    overflow: auto;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    font-size: var(--ui-text-xs);
    white-space: pre-wrap;
  }

  .live {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 22px 1fr auto;
    align-items: center;
    gap: 4px 10px;
  }

  .crumbs {
    grid-column: 2 / 4;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  small {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .quiet {
    height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .quiet:hover {
    background: var(--ui-input-hover);
  }

  .who {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .avatar {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
  }

  .meters {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    height: 14px;
  }

  .meters i {
    display: block;
    width: 3px;
    border-radius: 1px;
  }
</style>
