<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { Screen } from './swarm-scenario';
  import { MAX_PERSONAS, PilotKind, SUGGESTED, type GoalRow } from './swarm-setup';

  type Props = { routes?: string[]; onstart: (rows: GoalRow[], start: string, pilot: PilotKind) => void; onreplay?: (() => void) | null; onclose?: (() => void) | null };

  let { routes = ['/'], onstart, onreplay = null, onclose = null }: Props = $props();

  let rows = $state<GoalRow[]>([{ goal: '', screen: Screen.Desktop }]);
  let start = $state(routes[0] ?? '/');

  const ready = $derived(rows.some((row) => row.goal.trim() !== ''));
  const full = $derived(rows.length >= MAX_PERSONAS);

  function add(row: GoalRow) {
    const empty = rows.findIndex((one) => one.goal.trim() === '');
    if (empty >= 0) {
      rows[empty] = row;

      return;
    }
    if (!full) {
      rows.push(row);
    }
  }

  const flip = (index: number) => (rows[index].screen = rows[index].screen === Screen.Desktop ? Screen.Phone : Screen.Desktop);
</script>

<section class="setup" data-testid="swarm-setup" aria-label="Test with agents">
  <header>
    <h3>Test with agents</h3>
    {#if onclose}<button type="button" class="close" aria-label="Close" onclick={onclose}><X size={14} strokeWidth={1.5} /></button>{/if}
  </header>
  <p class="lead">Each person gets a goal and uses your pages like a visitor. Your own coding agent decides every step, so Feega spends no credits.</p>
  <ul class="rows">
    {#each rows as row, index (index)}
      <li>
        <input type="text" placeholder="What should this person do?" aria-label={`Goal ${index + 1}`} data-testid="swarm-goal" bind:value={row.goal} />
        <button type="button" class="device" data-testid="swarm-device" title="Switch device" onclick={() => flip(index)}>{row.screen === Screen.Desktop ? 'Desktop' : 'Phone'}</button>
        {#if rows.length > 1}<button type="button" class="drop" aria-label="Remove" onclick={() => rows.splice(index, 1)}><X size={12} strokeWidth={1.5} /></button>{/if}
      </li>
    {/each}
  </ul>
  {#if routes.length > 1}
    <label class="from">Start on <select bind:value={start} data-testid="swarm-start-page">{#each routes as route (route)}<option value={route}>{route}</option>{/each}</select></label>
  {/if}
  <div class="chips">
    {#each SUGGESTED as one (one.label)}
      <button type="button" class="chip" data-testid="swarm-suggested" disabled={full && rows.every((r) => r.goal.trim() !== '')} onclick={() => add({ goal: one.goal, screen: one.screen })}>{one.label}</button>
    {/each}
  </div>
  <footer>
    {#if onreplay}<button type="button" class="ghost" data-testid="swarm-replay" onclick={onreplay}>Replay saved test</button>{/if}
    <button type="button" class="ghost" data-testid="swarm-start-demo" disabled={!ready} title="Run with a built-in demo pilot, no coding agent needed" onclick={() => onstart(rows, start, PilotKind.Demo)}>Try without agent</button>
    <button type="button" class="go" data-testid="swarm-start" disabled={!ready} title="Your coding agent plays each person over Feega's MCP" onclick={() => onstart(rows, start, PilotKind.Agent)}>Start test</button>
  </footer>
</section>

<style>
  .setup {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 32px;
  }

  h3 {
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .lead {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.4;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    gap: 4px;
  }

  input,
  select,
  button {
    box-sizing: border-box;
    height: 28px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 0 8px;
    outline: none;
  }

  input:focus {
    border-color: var(--ui-accent);
  }

  select {
    padding: 0 6px;
  }

  button {
    padding: 0 10px;
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    background: var(--ui-input-hover);
  }

  button:disabled {
    color: var(--ui-text-3);
    cursor: default;
  }

  .drop,
  .close {
    display: grid;
    place-items: center;
    width: var(--ui-hit);
    height: var(--ui-hit);
    padding: 0;
    background: none;
    color: var(--ui-text-2);
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .chip {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .from {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    color: var(--ui-text-2);
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 4px;
    padding-top: var(--ui-space-2);
    border-top: 1px solid var(--ui-divider);
  }

  .go {
    background: var(--ui-accent);
    color: #fff;
    font-weight: 600;
  }

  .go:hover:not(:disabled) {
    background: var(--ui-accent);
  }

  .go:disabled {
    opacity: 0.4;
    color: #fff;
  }
</style>
