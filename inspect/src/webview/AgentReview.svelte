<script lang="ts">
  import { diffStat } from '../host/change-diff';
  import { FileKind, RunStatus, type RunView } from '../host/agent-runs/run-view';
  import type { FileDiff } from '../messages';
  import WorkingDot from './WorkingDot.svelte';
  import DiffView from './DiffView.svelte';

  let { run, onapprove, onreject, onagain, onenter }: { run: RunView; onapprove: () => void; onreject: () => void; onagain: (text: string) => void; onenter: () => void } = $props();

  const KIND_LABEL: Record<FileKind, string> = { [FileKind.Added]: 'new', [FileKind.Modified]: 'changed', [FileKind.Deleted]: 'deleted' };
  const HEAD: Record<RunStatus, string> = {
    [RunStatus.Working]: 'is working in a copy of your project',
    [RunStatus.Review]: '',
    [RunStatus.Applying]: 'is being applied',
    [RunStatus.Conflict]: 'could not be applied',
    [RunStatus.Failed]: 'could not be applied'
  };

  let asking = $state(false);
  let detail = $state(false);
  let followUp = $state('');

  const diffs = $derived(run.files.flatMap((file) => (file.diff ? [file.diff] : [])));
  const reviewable = $derived(run.status === RunStatus.Review || run.status === RunStatus.Conflict || run.status === RunStatus.Failed);
  const empty = $derived(run.status === RunStatus.Review && run.files.length === 0);
  const working = $derived(run.status === RunStatus.Working);
  const stat = $derived(`${run.files.length} ${run.files.length === 1 ? 'file' : 'files'} changed`);
  const statOf = (diff: FileDiff | null) => (diff ? diffStat(diff).split(' ').slice(1).join(' ') : 'binary');

  function again() {
    const text = followUp.trim();
    if (!text) {
      return;
    }

    onagain(text);
    followUp = '';
    asking = false;
  }
</script>

<section class="card" data-testid="agent-review" data-status={run.status} aria-label="Agent changes to review">
  {#if HEAD[run.status]}<h4 class="head">{#if working}<WorkingDot />{/if} <span class="who">{run.agent}</span> {HEAD[run.status]}</h4>{/if}

  {#if run.conflicts.length}
    <div class="conflict" data-testid="agent-review-conflict" role="alert">
      <strong>Your files changed since the agent started.</strong>
      <span>Nothing was applied. These files differ from what the agent began with:</span>
      <ul>{#each run.conflicts as path (path)}<li>{path}</li>{/each}</ul>
      <span>Reject this run, or ask again and tell the agent what changed.</span>
    </div>
  {/if}
  {#if run.note}<p class="failure" data-testid="agent-review-note" role="alert">{run.note}</p>{/if}

  {#if detail && run.files.length}
    <ul class="files" data-testid="agent-review-files">
      {#each run.files as file (file.path)}
        <li><span class="kind {file.kind}">{KIND_LABEL[file.kind]}</span> <span class="name">{file.path}</span> <span class="stat">{statOf(file.diff)}</span></li>
      {/each}
    </ul>
    {#if diffs.length}<DiffView {diffs} testid="agent-review-diff" />{/if}
  {/if}

  {#if asking}
    <div class="again">
      <input aria-label="Ask the agent again" data-testid="agent-review-again-input" placeholder="What should it change?" bind:value={followUp} onkeydown={(e) => (e.key === 'Enter' ? again() : e.key === 'Escape' ? (asking = false) : undefined)} />
      <button type="button" class="primary" data-testid="agent-review-again-send" disabled={!followUp.trim()} onclick={again}>Send</button>
    </div>
  {/if}

  <div class="actions">
    {#if empty}
      <span class="muted" data-testid="agent-review-empty">No changes</span>
    {:else if run.files.length && !working}
      <button type="button" class="link" data-testid="agent-review-stat" aria-expanded={detail} onclick={() => (detail = !detail)}>{stat}</button>
    {/if}

    {#if working}
      <button type="button" data-testid="agent-review-enter" onclick={onenter}>Follow</button>
      <button type="button" class="reject" data-testid="agent-review-reject" onclick={onreject}>Stop and discard</button>
    {:else}
      {#if reviewable && !empty}
        <button type="button" class="primary" data-testid="agent-review-approve" disabled={run.status === RunStatus.Conflict} onclick={onapprove}>Approve</button>
        <button type="button" class="reject" data-testid="agent-review-reject" disabled={run.status === RunStatus.Applying} onclick={onreject}>Reject</button>
      {/if}
      <details class="more" data-testid="agent-review-more">
        <summary aria-label="More actions">More</summary>
        <div class="menu">
          {#if reviewable}<button type="button" data-testid="agent-review-again" onclick={() => (asking = !asking)}>Ask again</button>{/if}
          <button type="button" data-testid="agent-review-enter" disabled={run.status === RunStatus.Applying} onclick={onenter}>Open worktree</button>
        </div>
      </details>
    {/if}
  </div>
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 8px 0;
    padding: 10px 12px;
    border: 1px solid var(--ui-border, rgb(128 128 128 / 0.3));
    border-radius: var(--ui-radius-lg, 10px);
    background: var(--ui-input);
    font-size: var(--ui-text-sm);
  }

  .head {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .who {
    color: var(--ui-accent);
  }

  .asked,
  .summary,
  .preview,
  .muted {
    margin: 0;
    color: var(--ui-text-2);
  }

  .asked {
    font-style: italic;
  }

  .summary {
    color: var(--ui-text-1, inherit);
    white-space: pre-wrap;
  }

  .plan {
    margin: 0;
    padding-left: 18px;
    color: var(--ui-text-2);
  }

  .files {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-family: var(--ui-mono, monospace);
    font-size: var(--ui-text-xs);
  }

  .kind {
    padding: 0 5px;
    border-radius: var(--ui-radius-md);
    background: color-mix(in srgb, var(--ui-text-3) 20%, transparent);
  }

  .kind.added {
    color: var(--ui-success, #2a9d4a);
  }

  .kind.deleted {
    color: var(--ui-danger, #d33);
  }

  .stat {
    color: var(--ui-text-3);
  }

  .conflict,
  .failure {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 8px;
    border-radius: var(--ui-radius-md);
    background: color-mix(in srgb, var(--ui-danger, #d33) 14%, transparent);
    color: var(--ui-text-1, inherit);
  }

  .conflict ul {
    margin: 0;
    padding-left: 18px;
    font-family: var(--ui-mono, monospace);
  }

  .preview {
    font-size: var(--ui-text-xs);
    color: var(--ui-text-3);
  }

  .again {
    display: flex;
    gap: 6px;
  }

  .again input {
    flex: 1;
    min-width: 0;
    padding: 4px 8px;
    border: 1px solid var(--ui-border, rgb(128 128 128 / 0.3));
    border-radius: var(--ui-radius-md);
    background: var(--ui-bg, transparent);
    color: inherit;
    font: inherit;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .actions .link {
    border: none;
    padding: 0;
    color: var(--ui-text-2);
    text-decoration: underline;
  }

  .more {
    margin-left: auto;
    position: relative;
  }

  .more summary {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .menu {
    position: absolute;
    right: 0;
    bottom: 100%;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px;
    border: 1px solid var(--ui-border, rgb(128 128 128 / 0.3));
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    white-space: nowrap;
  }

  button {
    padding: 4px 10px;
    border: 1px solid var(--ui-border, rgb(128 128 128 / 0.3));
    border-radius: var(--ui-radius-md);
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  button.primary {
    border-color: var(--ui-accent);
    background: var(--ui-accent);
    color: var(--ui-accent-fg, #fff);
  }

  button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  button.reject {
    color: var(--ui-danger, #d33);
  }
</style>
