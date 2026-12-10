<script lang="ts">
  import { page } from '$app/stores';
  import { NO_HINT, type LogRow } from '$lib/admin/errors';
  import type { ParamChip } from '$lib/admin/event-params';
  import TimelineEvent from './TimelineEvent.svelte';

  type Log = { rows: LogRow[]; total: number; page: number; pages: number };
  type TimelineItem = { id: string; event: string; errorClass: string | null; at: string; current: boolean; params: ParamChip[] };
  type Timeline = { state: 'loading' | 'failed' | 'ready'; events: TimelineItem[] };

  let { log }: { log: Log } = $props();

  const TIMELINE_URL = '/app/admin/stats/errors/timeline';
  const TIME_START = 5;
  const TIME_END = 19;
  const COLUMNS = 11;

  let open = $state<string>('');
  let timelines = $state<Record<string, Timeline>>({});

  const shown = (iso: string) => iso.slice(TIME_START, TIME_END).replace('T', ' ');

  function linkTo(target: number) {
    const params = new URLSearchParams($page.url.searchParams);

    params.set('page', String(target));

    return `?${params}`;
  }

  async function toggle(row: LogRow) {
    open = open === row.id ? '' : row.id;

    if (open !== row.id || timelines[row.id]) {
      return;
    }

    timelines[row.id] = { state: 'loading', events: [] };

    try {
      const response = await fetch(`${TIMELINE_URL}?id=${encodeURIComponent(row.id)}`);

      timelines[row.id] = response.ok ? { state: 'ready', events: (await response.json()).events } : { state: 'failed', events: [] };
    } catch {
      timelines[row.id] = { state: 'failed', events: [] };
    }
  }
</script>

{#if log.rows.length === 0}
  <p class="empty">No errors match.</p>
{:else}
  <div class="scroll">
    <table class="log" data-testid="error-log">
      <thead>
        <tr><th>Time (UTC)</th><th>Event</th><th>Class</th><th>Description</th><th>Area</th><th>Surface</th><th>OS</th><th>Framework</th><th>Version</th><th>Country</th><th>Install</th></tr>
      </thead>
      <tbody>
        {#each log.rows as row (row.id)}
          <tr class="entry" class:opened={open === row.id}>
            <td title="First {row.firstAt}">{shown(row.lastAt)}</td>
            <td>
              <button type="button" class="expand" aria-expanded={open === row.id} onclick={() => toggle(row)}>{row.event}</button>
              {#if row.count > 1}<span class="times" title="{row.count} events in one session">×{row.count}</span>{/if}
            </td>
            <td>{row.errorClass}</td>
            <td class:missing={row.hint === null} title={row.hint ?? NO_HINT}>{row.hint ?? NO_HINT}</td>
            <td>{row.area ?? '-'}</td>
            <td>{row.surface}</td>
            <td>{row.os}</td>
            <td>{row.framework}</td>
            <td>{row.extVersion}</td>
            <td>{row.country}</td>
            <td><code>{row.install}</code></td>
          </tr>
          {#if open === row.id}
            <tr class="timeline" data-testid="error-timeline">
              <td colspan={COLUMNS}>
                {#if timelines[row.id]?.state === 'ready'}
                  <ol>
                    {#each timelines[row.id].events as event (event.id)}
                      <TimelineEvent {event} />
                    {/each}
                  </ol>
                {:else if timelines[row.id]?.state === 'failed'}
                  <span class="note">Couldn't load this install's events.</span>
                {:else}
                  <span class="note">Loading.</span>
                {/if}
              </td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  </div>

  <nav class="pager" aria-label="Error log pages">
    {#if log.page > 1}<a href={linkTo(log.page - 1)} data-sveltekit-noscroll>Newer</a>{/if}
    <span>Page {log.page} of {log.pages}, {log.total} incidents</span>
    {#if log.page < log.pages}<a href={linkTo(log.page + 1)} data-sveltekit-noscroll>Older</a>{/if}
  </nav>
{/if}

<style>
  :global(.admin .scroll) {
    container-type: inline-size;
  }

  .expand {
    padding: 0;
    border: 0;
    background: none;
    color: var(--sx-ink);
    font: inherit;
    text-decoration: underline dotted;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  .times {
    margin-left: 6px;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--fx-orange);
    color: #000;
    font-size: 12px;
  }

  .opened td {
    background: color-mix(in srgb, var(--fx-blue) 10%, transparent);
  }

  .missing {
    color: var(--sx-ink-3);
  }

  td[title] {
    max-width: 320px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  code {
    font-size: 13px;
    color: var(--sx-ink-2);
  }

  .timeline td {
    white-space: normal;
    background: color-mix(in srgb, var(--fx-blue) 6%, transparent);
  }

  ol {
    position: sticky;
    left: 0;
    width: min(100%, calc(100cqw - 32px));
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 13px;
  }

  .pager {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 14px;
    font-size: 14px;
    color: var(--sx-ink-2);
  }

  .pager a {
    padding: 8px 16px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-pill);
    color: var(--sx-ink);
    text-decoration: none;
  }
</style>
