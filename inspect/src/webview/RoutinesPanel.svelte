<script lang="ts">
  import type { RoutineRow } from '../host/routines/rows';
  import type { RoutineProblem } from '../host/routines/store';
  import { ToHost, type HostMessage } from '../messages';
  import { HOST_COMMAND, nextText, runLine } from './routine-view';
  import Track from './Track.svelte';
  import './rail-popover.css';

  type Props = { routines: RoutineRow[]; problems?: RoutineProblem[]; note?: string | null; now: number; tohost: (message: HostMessage) => void; onask: () => void };

  let { routines, problems = [], note = null, now, tohost, onask }: Props = $props();

  $effect(() => tohost({ kind: ToHost.RoutinesList }));
</script>

<div class="routines">
  <div class="face-intro">
    <p class="face-title">Routines</p>
    <p class="face-note">Agents that start on their own</p>
  </div>
  {#if note}<p class="face-note line" role="status" data-testid="routines-note">{note}</p>{/if}
  {#each problems as bad (bad.id)}
    <p class="face-note line" role="alert" data-testid="routine-problem">{bad.id} is ignored. {bad.problem}</p>
  {/each}
  <div class="list" role="list">
    {#each routines as row (row.id)}
      <div class="routine" role="listitem" data-testid="routine-row" data-routine={row.id} data-enabled={row.enabled}>
        <div class="top">
          <span class="name">{row.name}</span>
          <button type="button" class="switch" role="switch" aria-checked={row.enabled} aria-label={row.name} data-testid="routine-toggle" onclick={() => tohost({ kind: ToHost.RoutineEnable, id: row.id, enabled: !row.enabled })}><Track on={row.enabled} /></button>
        </div>
        <p class="what">{row.prompt}</p>
        <p class="face-note">{row.trigger} · {row.agent} · {row.model}</p>
        <p class="face-note"><span data-testid="routine-next">{nextText(row, now)}</span> · <span data-testid="routine-cap">{row.runsToday} of {row.runsPerDay} runs today</span></p>
        {#if row.history.length}<p class="face-note" data-testid="routine-run-line">Last run: {runLine(row.history[0])}</p>{/if}
        {#if row.enabled && row.needsHost}<p class="face-note" data-testid="routine-needs-host">Needs a computer that stays on, running <code>{HOST_COMMAND}</code></p>{/if}
      </div>
    {/each}
  </div>
  {#if routines.length}
    <p class="face-note line">Ask the agent in chat to change this list</p>
  {:else}
    <p class="face-note line" data-testid="routines-empty">No routines yet. Ask an agent to set one up.</p>
    <div class="phone-actions">
      <button type="button" class="phone-cta primary" data-testid="routines-ask" onclick={onask}>Ask the agent</button>
    </div>
  {/if}
</div>

<style>
  .routines {
    display: flex;
    flex-direction: column;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 4px;
  }

  .routine {
    display: flex;
    flex-direction: column;
    gap: var(--sh-gap, 4px);
    padding: 8px;
    border-radius: var(--sh-r-row);
    box-shadow: inset 0 0 0 1px var(--ui-divider);
    overflow-wrap: anywhere;
  }

  .top {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .name {
    flex: 1;
    min-width: 0;
    color: var(--ui-text);
    font-size: var(--sh-t14);
    font-weight: 500;
  }

  .switch {
    display: flex;
    padding: 2px;
    border: 0;
    border-radius: 13px;
    background: none;
    outline: none;
    cursor: pointer;
  }

  .switch:focus-visible {
    box-shadow: 0 0 0 1.5px rgb(255 255 255 / 0.35);
  }

  .what {
    display: -webkit-box;
    overflow: hidden;
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--sh-t13);
    line-height: 1.4;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .line {
    padding: 8px var(--sh-row-pad) 4px;
  }
</style>
