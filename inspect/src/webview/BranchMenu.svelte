<script lang="ts">
    import { Popover } from 'bits-ui';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Check from '@lucide/svelte/icons/check';
  import FolderGit2 from '@lucide/svelte/icons/folder-git-2';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import GitCommitHorizontal from '@lucide/svelte/icons/git-commit-horizontal';
  import Plus from '@lucide/svelte/icons/plus';
  import { BranchOutcome, ToHost, ToView } from '../messages';
  import { branch } from './branch-state.svelte';
  import { BranchLabel, commitLine, dirtyLabel, filterBranches, newBranchName, triggerOf, worktreeLabel } from './branch-view';
  import { request, toHost } from './host';
  import { pending } from './pending';

  let { edits, oncommit, open = $bindable(false), label = BranchLabel.Name }: { edits: number; oncommit: () => void; open?: boolean; label?: BranchLabel } = $props();

  let query = $state('');
  let anchor = $state<HTMLElement | null>(null);
  let anchorWidth = $state(0);

  const view = $derived(branch.view);
  const trigger = $derived(view ? triggerOf(view) : null);
  const shown = $derived(view ? filterBranches(view.branches, query) : []);
  const creatable = $derived(view ? newBranchName(view.branches, query) : null);
  const refused = $derived(branch.result?.outcome === BranchOutcome.Dirty);
  const problem = $derived(branch.result?.outcome === BranchOutcome.Failed ? branch.result.text : null);
  const from = $derived(trigger?.text ?? '');
  const now = $derived(Date.now());

  $effect(() => {
    void edits;
    toHost({ kind: ToHost.GitBranches });
  });

  $effect(() => {
    if (branch.result?.outcome === BranchOutcome.Done) {
      open = false;
      query = '';
    }
  });

  function opened(next: boolean) {
    if (!next) {
      return;
    }
    anchorWidth = anchor?.getBoundingClientRect().width ?? 0;
    branch.result = null;
    query = '';
    toHost({ kind: ToHost.GitBranches });
  }

  function commitFirst() {
    branch.result = null;
    open = false;
    oncommit();
  }

  function act(message: Parameters<typeof toHost>[0]) {
    branch.result = null;
    return request(message, [ToView.GitBranchResult]);
  }
</script>

{#if trigger && view}
  <Popover.Root bind:open onOpenChange={opened}>
    <Popover.Trigger bind:ref={anchor} class="branch-trigger" title="Branch, worktree and commit" aria-label={`Branch ${trigger.text}`} data-detached={trigger.detached} data-dirty={trigger.dirty} data-testid="branch-button">
      <GitBranch size={12} />{#if label === BranchLabel.Name}<span class="branch-name" data-testid="branch-name">{trigger.text}</span>{/if}{#if trigger.dirty}<span class="branch-dot" title={dirtyLabel(view.dirty)} data-testid="branch-dirty"></span>{/if}{#if label === BranchLabel.Name}<ChevronDown size={12} class="branch-chevron" />{/if}
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content class="review-popover branch-popover" align="start" sideOffset={4} style={anchorWidth ? `width:${anchorWidth}px` : undefined} data-testid="branch-popover">
        <p class="state" data-dirty={trigger.dirty} data-testid="branch-state">{dirtyLabel(view.dirty)}</p>
        {#if trigger.detached}
          <p class="notice" data-testid="branch-detached">HEAD is detached at {trigger.text}. New commits belong to no branch until you create one.</p>
        {/if}
        {#if refused && branch.result}
          <div class="refusal" role="alert" data-testid="branch-refused">
            <p>{branch.result.text}</p>
            <div class="actions">
              <button type="button" class="primary" data-testid="branch-commit-first" onclick={commitFirst}>Commit first</button>
              <button type="button" data-testid="branch-cancel" onclick={() => (branch.result = null)}>Cancel</button>
            </div>
          </div>
        {/if}
        {#if problem}<p class="problem" role="alert" data-testid="branch-problem">{problem}</p>{/if}

        <h4>Branches</h4>
        <input class="search" type="text" placeholder="Search or name a new branch" aria-label="Search branches" data-testid="branch-search" bind:value={query} />
        <ul class="list" data-testid="branch-list">
          {#each shown as row (row.name)}
            <li>
              <button type="button" class="row" class:current={row.current} disabled={row.current} data-testid="branch-item" data-branch={row.name} use:pending={() => act({ kind: ToHost.GitSwitch, name: row.name })}>
                <span class="mark">{#if row.current && !trigger.detached}<Check size={12} />{/if}</span><span class="grow">{row.name}</span>
              </button>
            </li>
          {:else}
            <li class="empty">No branch matches.</li>
          {/each}
          {#if creatable}
            <li>
              <button type="button" class="row" data-testid="branch-create" use:pending={() => act({ kind: ToHost.GitBranchNew, name: creatable })}>
                <span class="mark"><Plus size={12} /></span><span class="grow">Create {creatable} from {from}</span>
              </button>
            </li>
          {/if}
        </ul>

        <h4>Worktrees</h4>
        <ul class="list" data-testid="worktree-list">
          {#each view.worktrees as tree (tree.path)}
            {@const label = worktreeLabel(tree)}
            <li>
              <button type="button" class="row" class:current={tree.current} disabled={tree.current || !view.canOpenWorktree} title={tree.path} data-testid="worktree-item" data-path={tree.path} use:pending={() => act({ kind: ToHost.GitOpenWorktree, path: tree.path })}>
                <span class="mark">{#if tree.current}<Check size={12} />{:else}<FolderGit2 size={12} />{/if}</span><span class="grow">{label.folder}</span><span class="meta">{label.branch}</span>
              </button>
            </li>
          {/each}
        </ul>

        <h4>Recent commits</h4>
        <p class="hint">Checking out a commit detaches HEAD.</p>
        <ul class="list" data-testid="commit-list">
          {#each view.commits as commit (commit.sha)}
            {@const line = commitLine(commit, now)}
            <li>
              <button type="button" class="row two" title={`Check out ${commit.short} (detached HEAD)`} data-testid="commit-item" data-sha={commit.sha} use:pending={() => act({ kind: ToHost.GitCheckoutCommit, sha: commit.sha })}>
                <span class="mark"><GitCommitHorizontal size={12} /></span><span class="grow"><span class="subject">{line.subject}</span><span class="meta">{commit.short} · {line.meta}</span></span>
              </button>
            </li>
          {:else}
            <li class="empty">No commits yet.</li>
          {/each}
        </ul>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
{/if}

<style>
  :global(.branch-trigger) {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    box-sizing: border-box;
    width: 100%;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  :global(.branch-trigger:hover),
  :global(.branch-trigger[data-state='open']) {
    border-color: var(--ui-field-border-hover);
    background: var(--ui-input-hover);
  }

  :global(.branch-trigger:focus-visible) {
    outline: 1px solid var(--ui-accent);
    outline-offset: 1px;
  }

  :global(.branch-chevron) {
    flex: none;
    margin-left: auto;
    color: var(--ui-text-3);
  }

  :global(.branch-trigger[data-detached='true']) {
    color: var(--ui-orange);
  }

  .branch-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .branch-dot {
    width: 6px;
    height: 6px;
    flex: none;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
  }

  :global(.branch-popover) {
    z-index: 60;
    box-sizing: border-box;
    width: 360px;
    max-width: calc(100vw - 16px);
    max-height: min(640px, calc(100vh - 80px));
    overflow-y: auto;
    gap: 4px;
  }

  h4 {
    margin: 8px 0 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  p {
    margin: 0;
  }

  .state {
    color: var(--ui-text-3);
  }

  .state[data-dirty='true'] {
    color: var(--ui-orange);
  }

  .notice,
  .hint {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .notice {
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .refusal,
  .problem {
    padding: 8px;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-orange) 14%, transparent);
    color: var(--ui-text);
  }

  .actions {
    display: flex;
    gap: 6px;
    margin-top: 8px;
  }

  .actions button {
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .actions .primary {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .search {
    box-sizing: border-box;
    width: 100%;
    height: 26px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    outline: none;
  }

  .list {
    display: flex;
    flex-direction: column;
    max-height: 150px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 5px 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:hover:not(:disabled) {
    background: var(--ui-input);
  }

  .row:disabled {
    cursor: default;
    opacity: 0.55;
  }

  .row.current {
    opacity: 1;
    color: var(--ui-text);
  }

  .mark {
    display: inline-flex;
    width: 14px;
    flex: none;
    justify-content: center;
    color: var(--ui-text-3);
  }

  .grow {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .row:not(.two) .grow {
    flex-direction: row;
    display: block;
  }

  .subject {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .meta {
    flex: none;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .grow .meta {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .empty {
    padding: 4px 6px;
    color: var(--ui-text-3);
  }
</style>
