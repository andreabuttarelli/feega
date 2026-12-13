<script lang="ts">
  import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
  import { BranchOutcome, PullDraft, PullPush, PullStatus, ToHost, type PullView } from '../messages';
  import { branch } from './branch-state.svelte';
  import { Side, pullLabel, routeLabel } from './branch-view';
  import { toHost } from './host';

  const SUBMENU_WIDTH = 340;
  const SUBMENU_GAP = 8;
  const SHELL = '[data-testid="branch-popover"]';
  const OPENS: Record<Side, string> = { [Side.Right]: 'ArrowRight', [Side.Left]: 'ArrowLeft' };
  const CLOSES: Record<Side, string> = { [Side.Right]: 'ArrowLeft', [Side.Left]: 'ArrowRight' };
  const TEXT_FIELDS = new Set(['INPUT', 'TEXTAREA']);

  let { pull, oncommit, open = $bindable(false) }: { pull: PullView; oncommit: () => void; open?: boolean } = $props();

  let side = $state(Side.Right);
  let base = $state('');
  let title = $state('');
  let body = $state('');
  let draft = $state(false);
  let row = $state<HTMLElement | null>(null);

  const created = $derived(branch.result?.outcome === BranchOutcome.Done && branch.result.url ? branch.result : null);
  const askable = $derived(pull.status === PullStatus.Ready);
  const shown = $derived(open || Boolean(created));
  const label = $derived(pull.pushed ? 'Create pull request' : 'Push and create');

  function begin() {
    const shell = row?.closest(SHELL)?.getBoundingClientRect();
    side = shell && window.innerWidth - shell.right < SUBMENU_WIDTH + SUBMENU_GAP ? Side.Left : Side.Right;
    base = pull.base;
    title = pull.title;
    body = pull.body;
    draft = false;
    branch.result = null;
    open = true;
  }

  function close() {
    open = false;
    if (created) {
      branch.result = null;
    }
    row?.focus();
  }

  function submit() {
    branch.result = null;
    toHost({ kind: ToHost.GitPullCreate, base, title, body, draft: draft ? PullDraft.Yes : PullDraft.No, push: pull.pushed ? PullPush.Skip : PullPush.Push });
  }

  const openLink = (url: string) => toHost({ kind: ToHost.GitPullOpen, url });

  function rowKey(event: KeyboardEvent) {
    if (event.key === OPENS[side] && askable) {
      event.preventDefault();
      begin();
    }
  }

  function subKey(event: KeyboardEvent) {
    const typing = TEXT_FIELDS.has((event.target as HTMLElement).tagName);
    if (event.key === CLOSES[side] && !typing) {
      event.preventDefault();
      close();
    }
  }
</script>

<h4>Pull request</h4>
{#if pull.status === PullStatus.Existing && pull.existing}
  {@const existing = pull.existing}
  <button type="button" class="row" title={pullLabel(existing)} data-testid="pr-existing" bind:this={row} onclick={() => openLink(existing.url)}>
    <span class="mark"><GitPullRequest size={12} /></span><span class="grow"><span class="subject">Open PR #{existing.number}</span><span class="meta">{pullLabel(existing)}</span></span>
  </button>
{:else if !askable}
  <button type="button" class="row" disabled data-testid="pr-row"><span class="mark"><GitPullRequest size={12} /></span><span class="grow">Create pull request</span></button>
  <p class="hint" data-testid="pr-reason">{pull.reason}</p>
{:else}
  <button type="button" class="row" aria-expanded={shown} data-testid="pr-row" bind:this={row} onclick={begin} onkeydown={rowKey}>
    <span class="mark"><GitPullRequest size={12} /></span><span class="grow">Create pull request</span><span class="meta">{pull.branch} → {pull.base}</span>
  </button>
{/if}

{#if shown}
  <div class="submenu" data-side={side} role="dialog" aria-label="Pull request" tabindex="-1" data-testid="pr-submenu" onkeydown={subKey}>
    {#if created?.url}
      <div class="done" data-testid="pr-created">
        <p>{created.text}</p>
        <div class="actions">
          <button type="button" class="primary" data-testid="pr-open" onclick={() => openLink(created.url!)}>Open</button>
          <button type="button" data-testid="pr-close" onclick={close}>Close</button>
        </div>
      </div>
    {:else}
      <form class="form" data-testid="pr-form" onsubmit={(event) => (event.preventDefault(), title.trim() && submit())}>
        <label>Base<input type="text" list="pr-bases" data-testid="pr-base" bind:value={base} /></label>
        <datalist id="pr-bases">{#each pull.bases as name (name)}<option value={name} data-testid="pr-base-option"></option>{/each}</datalist>
        <label>Title<input type="text" data-testid="pr-title" bind:value={title} /></label>
        <label>Description<textarea rows="4" data-testid="pr-body" bind:value={body}></textarea></label>
        <label class="inline"><input type="checkbox" data-testid="pr-draft" bind:checked={draft} />Draft</label>
        {#if pull.warning}
          <div class="warning" data-testid="pr-warning">
            <p>{pull.warning}</p>
            <button type="button" data-testid="pr-commit-first" onclick={oncommit}>Commit first</button>
          </div>
        {/if}
        <p class="hint" data-testid="pr-route">Created {routeLabel(pull.route)}.</p>
        <div class="actions">
          <button type="submit" class="primary" disabled={!title.trim()} data-testid="pr-submit">{label}</button>
          <button type="button" data-testid="pr-cancel" onclick={close}>Cancel</button>
        </div>
      </form>
    {/if}
  </div>
{/if}

<style>
  p {
    margin: 0;
  }

  h4 {
    margin: 8px 0 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .hint,
  .meta {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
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

  .submenu {
    position: absolute;
    top: 0;
    z-index: 20;
    display: flex;
    flex-direction: column;
    gap: 8px;
    box-sizing: border-box;
    width: 340px;
    max-height: calc(100vh - 80px);
    overflow-y: auto;
    padding: 12px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .submenu[data-side='right'] {
    left: calc(100% + 8px);
  }

  .submenu[data-side='left'] {
    right: calc(100% + 8px);
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .inline {
    flex-direction: row;
    align-items: center;
    gap: 6px;
  }

  input[type='text'],
  textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 4px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    outline: none;
    resize: vertical;
  }

  .warning,
  .done {
    padding: 8px;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-orange) 14%, transparent);
    color: var(--ui-text);
  }

  .warning button,
  .actions button {
    height: 24px;
    margin-top: 6px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .actions {
    display: flex;
    gap: 6px;
  }

  .actions .primary {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .actions button:disabled {
    cursor: default;
    opacity: 0.55;
  }

  .done p {
    overflow-wrap: anywhere;
  }
</style>
