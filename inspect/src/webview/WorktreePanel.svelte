<script lang="ts">
  import { clickThrough } from './click-through';
  import { Tooltip } from 'bits-ui';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import RailTip from './RailTip.svelte';
  import WorkingDot from './WorkingDot.svelte';
  import { toHost } from './host';
  import { ai } from './ai-state.svelte';
  import { agoOf } from './page-trail';
  import { trees, worktrees } from './worktree-panel.svelte';
  import { ROW_PX, rowRange, WINDOW_FROM_ROWS } from './tree-window';
  import { BranchOutcome, ClosedReason, GitState, RunPhase, ToHost, TreeChatState, type TreeRow } from '../messages';

  let { onclose, onchat }: { onclose: () => void; onchat: (chat: string) => void } = $props();

  let expanded = $state<string[]>([]);
  const LOOSE_SHOWN = 15;

  let closedOpen = $state(false);
  let composing = $state(false);
  let prompt = $state('');
  let sending = $state(false);

  const SKELETON_ROWS = [0, 1, 2, 3];

  let list = $state<HTMLElement | null>(null);
  let closedBlock = $state<HTMLElement | null>(null);
  let scrolled = $state(0);
  let listHeight = $state(0);

  const closedRows = $derived(view?.closed ?? []);
  const windowed = $derived(closedRows.length > WINDOW_FROM_ROWS);
  const range = $derived(windowed ? rowRange({ top: scrolled - (closedBlock?.offsetTop ?? 0), height: listHeight }, closedRows.length) : { first: 0, last: closedRows.length });
  const shownClosed = $derived(closedRows.slice(range.first, range.last));

  const view = $derived(trees.view);
  const looseShown = $derived((view?.trees ?? []).filter((tree) => tree.path === null).slice(0, LOOSE_SHOWN).map((tree) => tree.branch));
  const shownTrees = $derived((view?.trees ?? []).filter((tree) => tree.path !== null || looseShown.includes(tree.branch)));
  const base = $derived(view?.trees.find((tree) => tree.primary) ?? null);
  const agent = $derived(ai.agent ?? ai.agents.find((each) => each.installed)?.id ?? null);
  const RUN_LABEL: Record<RunPhase, string> = { [RunPhase.Working]: 'working', [RunPhase.Review]: 'review', [RunPhase.Other]: '' };

  $effect(() => {
    toHost({ kind: ToHost.Trees });
  });

  $effect(() => {
    if (trees.note?.outcome === BranchOutcome.Done && sending) {
      sending = false;
      composing = false;
      prompt = '';
    }
    if (trees.note?.outcome !== BranchOutcome.Done) {
      sending = false;
    }
  });

  function toggle(name: string) {
    expanded = expanded.includes(name) ? expanded.filter((each) => each !== name) : [...expanded, name];
  }

  function open(tree: TreeRow) {
    tree.path && !tree.current && toHost({ kind: ToHost.TreeOpen, path: tree.path });
  }

  function openChat(tree: TreeRow, chat: string) {
    if (!tree.current) {
      open(tree);
      return;
    }

    onchat(chat);
    onclose();
  }

  function pick(tree: TreeRow) {
    toggle(tree.branch);
    open(tree);
  }

  function start() {
    if (!agent || !prompt.trim() || sending) {
      return;
    }

    sending = true;
    toHost({ kind: ToHost.TreeTask, prompt, agent });
  }

  function compare(tree: TreeRow) {
    if (!base?.path || !tree.path) {
      return;
    }

    trees.compare = { base, tree };
    worktrees.open = false;
  }

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
    }
  }

  const goOn = clickThrough();
</script>

<svelte:window onkeydowncapture={keydown} />

<button type="button" class="scrim" aria-label="Close branches" data-testid="worktree-scrim" onclick={(event) => (onclose(), void goOn(event))}></button>
<Tooltip.Provider delayDuration={250}>
<section class="overlay" data-testid="worktree-panel" aria-label="Branches and worktrees">
  <header>
    <span class="title">Worktrees</span>
    <RailTip label="New agent task" side="bottom"><button type="button" class="icon" aria-label="New agent task" data-testid="worktree-new" onclick={() => (composing = !composing)}><Plus size={14} /></button></RailTip>
    <RailTip label="Close (Esc)" side="bottom"><button type="button" class="icon" aria-label="Close" data-testid="worktree-close" onclick={onclose}><X size={14} /></button></RailTip>
  </header>
  {#if composing}
    <form class="task" data-testid="worktree-task" onsubmit={(event) => (event.preventDefault(), start())}>
      <textarea bind:value={prompt} rows="3" placeholder="What should the agent do? It gets its own worktree and branch." aria-label="Agent task" data-testid="worktree-task-input"></textarea>
      <button type="submit" class="go" disabled={!agent || !prompt.trim() || sending} data-testid="worktree-task-start">{sending ? 'Starting…' : 'Start agent'}</button>
    </form>
  {/if}
  {#if trees.note && trees.note.outcome !== BranchOutcome.Done}
    <p class="note" data-testid="worktree-note">{trees.note.text}</p>
  {/if}
  <div class="list" data-testid="worktree-list" bind:this={list} bind:clientHeight={listHeight} onscroll={() => (scrolled = list?.scrollTop ?? 0)}>
    {#if view && view.state !== GitState.Ready}
      <p class="empty">This folder is not a git repository.</p>
    {/if}
    {#if view === null}
      {#each SKELETON_ROWS as at (at)}
        <div class="skeleton" data-testid="worktree-skeleton" aria-hidden="true"></div>
      {/each}
    {/if}
    {#each shownTrees as tree (tree.branch)}
      {@const unfolded = expanded.includes(tree.branch)}
      <div class="row">
        <button type="button" class="branch" class:active={tree.current} aria-expanded={unfolded} data-testid="worktree-branch" data-branch={tree.branch} onclick={() => pick(tree)}>
          <span class="chev">{#if unfolded}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}</span>
          <GitBranch size={13} />
          <span class="name">{tree.branch}</span>
          {#if tree.running}<span class="run" data-testid="worktree-running"><WorkingDot /></span>{/if}
          {#if tree.run === RunPhase.Review}<span class="badge" data-testid="worktree-review">{RUN_LABEL[tree.run]}</span>{/if}
          {#if tree.pr}<span class="pr" title="Open pull request #{tree.pr.number}" data-testid="worktree-pr"><GitPullRequest size={13} /></span>{/if}
        </button>
        {#if tree.path && !tree.primary}
          <RailTip label="Compare with {base?.branch ?? 'base'}" side="bottom"><button type="button" class="icon cmp" aria-label="Compare {tree.branch}" data-testid="worktree-compare" data-branch={tree.branch} onclick={() => compare(tree)}><Columns2 size={14} /></button></RailTip>
        {/if}
      </div>
      {#if unfolded}
        {#each tree.chats as chat (chat.id)}
          <button type="button" class="chat" data-testid="worktree-chat" onclick={() => openChat(tree, chat.id)}>
            <span class="chat-title">{chat.title}</span>
            {#if chat.state === TreeChatState.Running}<span class="run"><WorkingDot /></span>{:else}<span class="age">{agoOf(chat.at, Date.now())}</span>{/if}
          </button>
        {:else}
          <div class="chat none">No chats here</div>
        {/each}
      {/if}
    {/each}
    <button type="button" class="branch closed" aria-expanded={closedOpen} data-testid="worktree-closed" onclick={() => (closedOpen = !closedOpen)}>
      <span class="chev">{#if closedOpen}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}</span>
      <span class="name plain">Closed {view?.closed.length ?? 0}</span>
    </button>
    {#if closedOpen}
      <div class="closed-rows" bind:this={closedBlock}>
        <div style:height="{range.first * ROW_PX}px" aria-hidden="true"></div>
        {#each shownClosed as row (row.name + row.reason)}
          <div class="chat" data-testid="worktree-closed-row"><span class="chat-title">{row.name}</span><span class="age">{row.reason === ClosedReason.Merged ? 'merged' : 'removed'}</span></div>
        {/each}
        <div style:height="{(closedRows.length - range.last) * ROW_PX}px" aria-hidden="true"></div>
      </div>
    {/if}
  </div>
</section>
</Tooltip.Provider>

<style>
  .closed-rows {
    display: flex;
    flex-direction: column;
  }

  .skeleton {
    height: 12px;
    width: 55%;
    margin: 10px 14px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-md);
  }

  .scrim {
    position: fixed;
    z-index: 50;
    top: 0;
    left: 48px;
    width: calc(100% - 48px);
    height: 100%;
    border: 0;
    padding: 0;
    background: rgb(0 0 0 / 0.25);
    animation: fade 180ms ease-out both;
    cursor: default;
  }

  .overlay {
    position: fixed;
    z-index: 51;
    top: 0;
    left: var(--rail-w, 44px);
    bottom: 0;
    width: min(320px, calc(100vw - 56px));
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    box-shadow: 8px 0 24px rgb(0 0 0 / 0.25);
    color: var(--ui-text);
    animation: slide 180ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes slide {
    from {
      transform: translateX(-24px);
      opacity: 0;
    }
  }

  @keyframes fade {
    from {
      opacity: 0;
    }
  }

  header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px 10px 6px 14px;
  }

  .title {
    flex: 1;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .switch-row {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-right: 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .switch {
    display: flex;
    flex: none;
  }

  .switch input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .track {
    position: relative;
    flex: none;
    width: 30px;
    height: 18px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-line-strong);
    transition: background var(--ui-dur-fast);
  }

  .track::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-thumb);
    transition: transform var(--ui-dur-fast);
  }

  .switch input:checked + .track {
    background: var(--ui-accent);
  }

  .switch input:checked + .track::after {
    transform: translateX(12px);
  }

  .icon {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 1px;
    flex: 1;
    min-height: 0;
    padding: 4px 8px 12px;
    overflow: auto;
  }

  .branch {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 8px 0 4px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
    cursor: pointer;
  }

  .branch:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .branch.active {
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-text);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ui-accent) 55%, transparent);
  }

  .chev {
    display: grid;
    place-items: center;
    width: 14px;
    color: var(--ui-text-3);
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-family: var(--vscode-editor-font-family, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .name.plain {
    font-family: inherit;
    font-size: var(--ui-text-sm);
  }

  .closed {
    margin-top: 6px;
  }

  .pr {
    display: grid;
    place-items: center;
    color: var(--ui-success, #2a9d4a);
  }

  .chat {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 26px;
    padding: 0 8px 0 34px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    font: inherit;
    text-align: left;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .chat:hover {
    background: var(--ui-hover);
    color: var(--ui-text);
  }

  .chat-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .age {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .run {
    display: grid;
    place-items: center;
  }

  .task {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 0 10px 8px 14px;
  }

  .task textarea {
    resize: vertical;
    padding: 8px;
    border: 1px solid var(--ui-line-strong);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  .go {
    align-self: flex-end;
    height: 26px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: var(--ui-accent-text, #fff);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .go:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .note,
  .empty {
    margin: 0 14px 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .row .branch {
    flex: 1;
    min-width: 0;
  }

  .cmp {
    flex: none;
  }

  .badge {
    padding: 1px 6px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-accent) 22%, transparent);
    color: var(--ui-text);
    font-size: 10px;
  }

  .chat.none {
    color: var(--ui-text-3);
    cursor: default;
  }
</style>
