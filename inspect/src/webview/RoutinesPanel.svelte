<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy';
  import Play from '@lucide/svelte/icons/play';
  import type { RoutineRow } from '../host/routines/rows';
  import type { RoutineProblem } from '../host/routines/store';
  import { ago } from './agent-summary';
  import { HISTORY_SHOWN, HOST_COMMAND, nextText, runLine } from './routine-view';

  type Props = { routines: RoutineRow[]; problems?: RoutineProblem[]; note?: string | null; now: number; onrun: (id: string) => void; onenable: (id: string, enabled: boolean) => void; oncopy: (text: string) => void };

  let { routines, problems = [], note = null, now, onrun, onenable, oncopy }: Props = $props();
</script>

<section class="routines" aria-label="Routines" data-testid="routines-panel">
  <header>
    <h4>Routines</h4>
    <span class="count">{routines.length}</span>
  </header>
  {#if note}
    <p class="note" data-testid="routines-note">{note}</p>
  {/if}
  {#each problems as bad (bad.id)}
    <p class="problem" role="alert" data-testid="routine-problem"><strong>{bad.id}.json</strong> is ignored. {bad.problem}</p>
  {/each}
  {#each routines as row (row.id)}
    <div class="routine" data-testid="routine-row" data-routine={row.id} data-enabled={row.enabled}>
      <div class="top">
        <div class="titles">
          <span class="name">{row.name}</span>
          <span class="meta">{row.trigger} · {row.agent} · {row.scope.join(', ')}</span>
        </div>
        <button type="button" class="act" data-testid="routine-run" aria-label={`Run ${row.name} now`} onclick={() => onrun(row.id)}><Play size={12} />Run now</button>
        <button type="button" class="act" class:on={row.enabled} data-testid="routine-toggle" aria-pressed={row.enabled} onclick={() => onenable(row.id, !row.enabled)}>{row.enabled ? 'On' : 'Off'}</button>
      </div>
      <div class="facts">
        <span data-testid="routine-next">{nextText(row, now)}</span>
        <span data-testid="routine-cap">{row.runsToday} of {row.runsPerDay} runs today</span>
      </div>
      {#if row.hook}
        <div class="hook" data-testid="routine-hook">
          <span class="url">{row.hook.url}</span>
          <button type="button" class="act" aria-label="Copy URL" onclick={() => oncopy(row.hook!.url)}><Copy size={12} />URL</button>
          <button type="button" class="act" aria-label="Copy secret" onclick={() => oncopy(row.hook!.secret)}><Copy size={12} />Secret</button>
        </div>
      {:else if row.enabled && row.needsHost}
        <div class="needs" data-testid="routine-needs-host">
          <span>No host is receiving events for this routine. Run this on a computer that stays on:</span>
          <code>{HOST_COMMAND}</code>
          <button type="button" class="act" aria-label="Copy command" onclick={() => oncopy(HOST_COMMAND)}><Copy size={12} />Command</button>
        </div>
      {/if}
      <details class="history">
        <summary data-testid="routine-history-toggle">History ({row.history.length})</summary>
        {#each row.history.slice(0, HISTORY_SHOWN) as run (run.at)}
          <div class="run" data-testid="routine-run-line"><span class="when">{ago(run.at, now)}</span><span class="what">{runLine(run)}</span></div>
        {:else}
          <p class="none">No runs yet.</p>
        {/each}
      </details>
    </div>
  {:else}
    <p class="none" data-testid="routines-empty">No routines yet. Add one as a JSON file in .feega/routines.</p>
  {/each}
</section>

<style>
  .routines {
    padding: 18px 20px;
    font-size: var(--ui-text-xs);
  }

  .problem {
    margin: 0 0 10px;
    padding: 8px 10px;
    border: 1px solid var(--ui-warning, #e8a33d);
    border-radius: 8px;
    color: var(--ui-warning, #e8a33d);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 12px;
  }

  h4 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .count,
  .meta,
  .facts,
  .none,
  .needs,
  .note {
    color: var(--ui-text-3);
  }

  .routine {
    padding: 8px 0;
    border-top: 1px solid var(--ui-divider);
  }

  .top {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .titles {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .name {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .meta {
    overflow-wrap: anywhere;
  }

  .act {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: 6px;
    background: color-mix(in srgb, var(--ui-text) 6%, transparent);
    color: var(--ui-text-2);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
    transition: background 140ms ease, color 140ms ease;
  }

  .act:hover {
    background: color-mix(in srgb, var(--ui-text) 12%, transparent);
    color: var(--ui-text);
  }

  .act.on {
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.1);
  }

  .facts {
    display: flex;
    gap: 12px;
    padding-top: 4px;
  }

  .hook {
    display: flex;
    align-items: center;
    gap: 6px;
    padding-top: 6px;
  }

  .url {
    flex: 1;
    min-width: 0;
    color: var(--ui-text-2);
    font-family: var(--ui-mono, monospace);
    overflow-wrap: anywhere;
  }

  .needs,
  .note {
    margin: 6px 0 0;
  }

  .needs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    overflow-wrap: anywhere;
  }

  .needs code {
    color: var(--ui-text-2);
    font-family: var(--ui-mono, monospace);
  }

  .history {
    padding-top: 6px;
  }

  summary {
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .run {
    display: flex;
    gap: 8px;
    padding: 3px 0 0 12px;
  }

  .when {
    flex: none;
    width: 28px;
    color: var(--ui-text-3);
  }

  .what {
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
