<script lang="ts">
  import AgentAvatar from './AgentAvatar.svelte';
  import { Badge } from './agent-badge';
  import { Period, ago, type AgentRow, type SummaryItem } from './agent-summary';

  type Props = { rows: AgentRow[]; period: Period; now: number; onperiod: (period: Period) => void; onopen: (item: SummaryItem) => void };

  let { rows, period, now, onperiod, onopen }: Props = $props();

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
      {#each [...row.recent.slice(0, 2), ...row.suggestions.slice(0, 2)] as item (item.proposal ?? `${item.label}:${item.route}`)}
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
</section>

<style>
  .summary {
    padding: var(--ui-space-2) var(--ui-space-4) var(--ui-space-3);
    border-top: 1px solid var(--ui-divider);
    font-size: var(--ui-text-xs);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 4px;
  }

  h4 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .periods {
    display: flex;
    gap: 2px;
  }

  .periods button {
    height: 18px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    cursor: pointer;
  }

  .periods button.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .agent {
    padding: 4px 0;
  }

  .who {
    display: flex;
    align-items: center;
    gap: 6px;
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
    gap: 6px;
    width: 100%;
    height: 20px;
    padding: 0 0 0 22px;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .item:hover {
    background: var(--ui-input);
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
