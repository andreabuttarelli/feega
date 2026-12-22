<script lang="ts">
  import AgentAvatar from './AgentAvatar.svelte';
  import { Badge } from './agent-badge';
  import { SourceState, type SourceStatus } from '../host/signals/sources';
  import { Period, ago, type AgentRow, type SummaryItem } from './agent-summary';

  type Props = { rows: AgentRow[]; sources?: SourceStatus[]; period: Period; now: number; onperiod: (period: Period) => void; onopen: (item: SummaryItem) => void };

  let { rows, sources = [], period, now, onperiod, onopen }: Props = $props();

  const unplugged = $derived(sources.filter((one) => one.state === SourceState.NotConnected));

  const PERIODS: { period: Period; label: string }[] = [
    { period: Period.Today, label: 'Today' },
    { period: Period.Week, label: 'This week' }
  ];
</script>

<section class="summary" aria-label="What agents did" data-testid="agent-summary">
  <header>
    <h4>Agents</h4>
    <div class="periods" role="group" aria-label="Period">
      {#each PERIODS as one (one.period)}
        <button type="button" class:on={period === one.period} aria-pressed={period === one.period} data-testid="summary-period" data-period={one.period} onclick={() => onperiod(one.period)}>{one.label}</button>
      {/each}
    </div>
  </header>
  {#each rows as row (row.agent)}
    <div class="agent" data-testid="summary-agent" data-agent={row.agent}>
      <div class="who">
        <AgentAvatar seed={row.agent} provider={row.agent} label={row.agent} size={16} badge={Badge.Hidden} />
        <span class="name">{row.agent}</span>
        <span class="counts" data-testid="summary-counts">{row.accepted} accepted · {row.discarded} discarded · {row.review} to review</span>
      </div>
      {#each [...row.recent.slice(0, 2), ...row.suggestions.slice(0, 2)] as item, index (item.proposal ?? `${item.label}:${item.route}:${index}`)}
        <button type="button" class="item" data-testid="summary-item" onclick={() => onopen(item)}>
          <span class="label">{item.label}</span>
          <span class="route">{item.route}</span>
          <span class="when">{item.at ? ago(item.at, now) : 'idea'}</span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="none">No agent activity yet.</p>
  {/each}
  {#if unplugged.length > 0}
    <ul class="sources" data-testid="signal-sources">
      {#each unplugged as one (one.kind)}
        <li data-testid="signal-source" data-kind={one.kind}><span class="source-name">{one.source}</span> not connected. {one.hint}</li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .summary {
    padding: 18px 20px;
    font-size: var(--ui-text-xs);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 12px;
  }

  h4 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .periods {
    display: flex;
    gap: 2px;
    padding: 2px;
    border-radius: 8px;
    background: var(--ui-backdrop);
  }

  .periods button {
    height: 22px;
    padding: 0 8px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
    transition: background 140ms ease, color 140ms ease;
  }

  .periods button:hover {
    color: var(--ui-text-2);
  }

  .periods button.on {
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.1);
  }

  .agent {
    padding: 6px 0;
  }

  .sources {
    margin: 8px 0 0;
    padding: 0;
    color: var(--ui-text-3);
    list-style: none;
  }

  .sources li {
    padding: 2px 0;
  }

  .source-name {
    color: var(--ui-text-2);
    font-weight: 500;
  }

  .who {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 4px;
  }

  .name {
    font-weight: 600;
  }

  .counts {
    overflow: hidden;
    color: var(--ui-text-3);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .item {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    height: 26px;
    padding: 0 8px 0 22px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 140ms ease;
  }

  .item:hover {
    background: var(--ui-backdrop);
  }

  .label {
    overflow: hidden;
    flex: 1;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .route,
  .when,
  .none {
    color: var(--ui-text-3);
  }
</style>
