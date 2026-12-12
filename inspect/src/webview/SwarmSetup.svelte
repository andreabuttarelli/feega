<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { Screen } from './swarm-scenario';
  import { MAX_PERSONAS, PilotKind, SUGGESTED, type GoalRow } from './swarm-setup';

  type Props = { routes?: string[]; onstart: (rows: GoalRow[], start: string, pilot: PilotKind) => void; onreplay?: (() => void) | null; onclose: () => void };

  let { routes = ['/'], onstart, onreplay = null, onclose }: Props = $props();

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
    <button type="button" class="close" aria-label="Close" onclick={onclose}><X size={14} strokeWidth={1.5} /></button>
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
    position: absolute;
    right: 16px;
    bottom: 72px;
    z-index: 40;
    width: 380px;
    padding: 14px;
    border: 1px solid var(--ui-border, #fff2);
    border-radius: var(--ui-radius-lg, 14px);
    background: var(--ui-bg-raised, var(--ui-bg, #11162b));
    color: var(--ui-text);
    box-shadow: 0 18px 50px #0008;
    font-size: var(--ui-text-sm, 12px);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  h3 {
    margin: 0;
    font-size: 14px;
  }

  .lead {
    margin: 8px 0 12px;
    opacity: 0.7;
    line-height: 1.4;
  }

  .rows {
    display: grid;
    gap: 8px;
    margin: 0 0 10px;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    gap: 6px;
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 7px 9px;
    border: 1px solid var(--ui-border, #fff3);
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font: inherit;
  }

  button {
    border: 1px solid var(--ui-border, #fff3);
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .device,
  .chip {
    padding: 5px 10px;
  }

  .drop,
  .close {
    display: grid;
    place-items: center;
    width: 26px;
    border: 0;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 14px;
  }

  .go {
    padding: 7px 14px;
    border: 0;
    background: var(--ui-accent, #ff6a1a);
    color: #fff;
    font-weight: 600;
  }

  .go:disabled,
  .chip:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .from {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }

  select {
    border: 1px solid var(--ui-border, #fff3);
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font: inherit;
    padding: 4px 6px;
  }

  .ghost {
    padding: 7px 12px;
  }
</style>
