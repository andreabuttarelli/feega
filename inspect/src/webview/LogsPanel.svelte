<script lang="ts">
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import { tick } from 'svelte';
  import { LogLevel } from '../messages';
  import { clearLogs, logs, openLogs } from './logs-state.svelte';
  import { atTail } from './logs-view';

  let scroller = $state<HTMLElement | null>(null);
  let following = $state(true);

  $effect(() => {
    logs.lines.length;
    if (!scroller || !following) {
      return;
    }
    const view = scroller;
    void tick().then(() => (view.scrollTop = view.scrollHeight));
  });

  const onscroll = () => scroller && (following = atTail(scroller));
</script>

<section class="logs" data-testid="logs-panel" aria-label="Dev server logs">
  <header class="bar">
    <strong>Logs</strong>
    {#if !following}<button type="button" class="text" data-testid="logs-follow" onclick={() => ((following = true), scroller && (scroller.scrollTop = scroller.scrollHeight))}>Paused, jump to latest</button>{/if}
    <span class="spacer"></span>
    <button type="button" class="tool" aria-label="Clear the logs" title="Clear" data-testid="logs-clear" onclick={clearLogs}><Trash2 size={14} /></button>
    <button type="button" class="tool" aria-label="Close the logs" data-testid="logs-close" onclick={() => openLogs(false)}><X size={14} /></button>
  </header>
  <div class="lines" bind:this={scroller} {onscroll} data-testid="logs-lines">
    {#each logs.lines as line (line.id)}
      <div class="line" class:warn={line.level === LogLevel.Warn} class:error={line.level === LogLevel.Error} data-level={line.level}>{line.text}</div>
    {:else}
      <div class="empty">The dev server printed nothing yet.</div>
    {/each}
  </div>
</section>

<style>
  .logs {
    flex: none;
    position: relative;
    z-index: 25;
    height: 240px;
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    flex: none;
    padding: 0 8px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .spacer {
    flex: 1;
  }

  .tool,
  .text {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  .tool:hover,
  .text:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .lines {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 6px 10px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px;
    line-height: 1.5;
    user-select: text;
  }

  .line {
    white-space: pre-wrap;
    word-break: break-word;
    color: var(--ui-text-2);
  }

  .line.warn {
    color: #b7791f;
  }

  .line.error {
    color: #e5484d;
    background: color-mix(in srgb, #e5484d 10%, transparent);
  }

  .empty {
    color: var(--ui-text-3, var(--ui-text-2));
  }
</style>
