<script lang="ts">
  import type { RoutineRow } from '../host/routines/rows';
  import type { RoutineProblem } from '../host/routines/store';
  import { ToHost, type HostMessage } from '../messages';
  import { HOST_COMMAND, nextText, runLine } from './routine-view';
  import Track from './Track.svelte';

  type Props = { routines: RoutineRow[]; agents?: { slug: string; name: string }[]; problems?: RoutineProblem[]; note?: string | null; now: number; tohost: (message: HostMessage) => void; onask: () => void };

  let { routines, agents = [], problems = [], note = null, now, tohost, onask }: Props = $props();

  const nameOf = (slug: string): string => agents.find((agent) => agent.slug === slug)?.name ?? slug;

  $effect(() => tohost({ kind: ToHost.RoutinesList, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }));
</script>

<div class="fm-kit">
  {#if note}<p class="fm-note" role="status" data-testid="routines-note">{note}</p>{/if}
  {#each problems as bad (bad.id)}
    <p class="fm-note" role="alert" data-testid="routine-problem">{bad.id} is ignored. {bad.problem}</p>
  {/each}
  <div role="list">
    {#each routines as row (row.id)}
      <div class="fm-group" role="listitem" data-testid="routine-row" data-routine={row.id} data-enabled={row.enabled}>
        <button type="button" class="fm-row" role="switch" aria-checked={row.enabled} data-testid="routine-toggle" onclick={() => tohost({ kind: ToHost.RoutineEnable, id: row.id, enabled: !row.enabled })}><span class="fm-name">{row.name}</span><Track on={row.enabled} /></button>
        <p class="fm-note what">{row.prompt}</p>
        <p class="fm-note">{row.trigger} · {nameOf(row.agent)} · {row.model}</p>
        <p class="fm-note"><span data-testid="routine-next">{nextText(row, now)}</span> · <span data-testid="routine-cap">{row.runsToday} of {row.runsPerDay} runs today</span></p>
        {#if row.history.length}<p class="fm-note" data-testid="routine-run-line">Last run: {runLine(row.history[0])}</p>{/if}
        {#if row.enabled && row.needsHost}<p class="fm-note" data-testid="routine-needs-host">Needs a computer that stays on, running <code>{HOST_COMMAND}</code></p>{/if}
      </div>
    {/each}
  </div>
  {#if routines.length}
    <p class="fm-note">Ask Feego in chat to change this list</p>
  {:else}
    <p class="fm-note" data-testid="routines-empty">No routines yet. Ask Feego to set one up.</p>
    <div class="fm-group">
      <button type="button" class="fm-row fm-go" data-testid="routines-ask" onclick={onask}>Ask Feego</button>
    </div>
  {/if}
</div>

<style>
  .fm-kit {
    overflow-wrap: anywhere;
  }

  .what {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
</style>
