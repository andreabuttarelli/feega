<script lang="ts">
  import { dock as shared } from './swarm-dock.svelte';
  import { RunPhase } from './swarm-run.svelte';
  import { METER_COLOR, inkOf, moodTitle } from './swarm-look';
  import { METERS } from '../swarm/mood';
  import SwarmSetup from './SwarmSetup.svelte';
  import SwarmPanel from './SwarmPanel.svelte';

  type Props = { dock?: typeof shared };

  let { dock = shared }: Props = $props();

  const source = $derived(dock.source);

  function copyReport() {
    const reply = dock.report();
    if (reply.ok && reply.report) {
      void navigator.clipboard.writeText(reply.report);
    }
  }

  const working = $derived(source?.phase === RunPhase.Preparing || source?.phase === RunPhase.Running);
</script>

<div class="agents" data-testid="swarm-agents">
  {#if !source}
    <p class="empty" data-testid="swarm-empty">Open Flows to test the site with agents.</p>
  {:else if working}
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
    <button type="button" class="stop" data-testid="swarm-stop" onclick={() => dock.stop()}>Stop test</button>
  {:else if source.phase === RunPhase.Done && source.summary}
    <SwarmPanel summary={source.summary} onfix={source.fix} onclose={() => dock.stop()} oncopy={copyReport} onfocus={source.focus} />
  {:else}
    <SwarmSetup routes={source.routes} onstart={(rows, start, pilot) => dock.start(rows, start, pilot)} onreplay={source.canReplay ? source.replay : null} />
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
    margin: 0;
    color: var(--ui-text-2);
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

  .stop {
    height: 28px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .stop:hover {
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
