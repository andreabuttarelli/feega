<script lang="ts">
  import type { ParamChip } from '$lib/admin/event-params';

  type TimelineEvent = { id: string; event: string; errorClass: string | null; at: string; current: boolean; params: ParamChip[] };

  const TIME_END = 19;

  let { event }: { event: TimelineEvent } = $props();

  const clock = (iso: string) => iso.slice(11, TIME_END);
</script>

<li class:current={event.current}>
  {#if event.params.length > 0}
    <details>
      <summary><time>{clock(event.at)}</time><span>{event.event}</span>{#if event.errorClass}<em>{event.errorClass}</em>{/if}</summary>
      <dl>
        {#each event.params as param (param.label)}
          <dt>{param.label}</dt>
          <dd>{param.value}</dd>
        {/each}
      </dl>
    </details>
  {:else}
    <div class="line"><time>{clock(event.at)}</time><span>{event.event}</span>{#if event.errorClass}<em>{event.errorClass}</em>{/if}</div>
  {/if}
</li>

<style>
  li {
    color: var(--sx-ink-2);
    font-size: 13px;
  }

  li.current {
    color: var(--sx-ink);
    font-weight: 600;
  }

  li.current span {
    color: var(--fx-orange);
  }

  summary,
  .line {
    display: flex;
    gap: 14px;
    cursor: pointer;
    list-style: none;
  }

  .line {
    cursor: default;
    padding-left: 18px;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  summary::before {
    content: '›';
    width: 4px;
    color: var(--sx-ink-3);
    transition: transform 0.12s ease;
  }

  details[open] > summary::before {
    transform: rotate(90deg);
  }

  em {
    color: var(--fx-lost);
    font-style: normal;
  }

  time {
    font-variant-numeric: tabular-nums;
    color: var(--sx-ink-3);
  }

  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 2px 16px;
    margin: 6px 0 8px 18px;
    font-size: 12px;
    font-weight: 400;
    color: var(--sx-ink-3);
  }

  dt {
    color: var(--sx-ink-3);
  }

  dd {
    margin: 0;
    color: var(--sx-ink-2);
    font-variant-numeric: tabular-nums;
  }
</style>
