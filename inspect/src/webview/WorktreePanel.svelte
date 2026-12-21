<script lang="ts">
  import { Tooltip } from 'bits-ui';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
  import X from '@lucide/svelte/icons/x';
  import RailTip from './RailTip.svelte';
  import WorkingDot from './WorkingDot.svelte';
  import { worktrees } from './worktree-panel.svelte';
  import { ChatState, CLOSED_COUNT, EXPANDED_AT_START, MOCK_BRANCHES } from './worktree-mock';

  let { onclose }: { onclose: () => void } = $props();

  let expanded = $state<string[]>([...EXPANDED_AT_START]);
  let asWorktree = $state(true);
  let closedOpen = $state(false);

  function toggle(name: string) {
    expanded = expanded.includes(name) ? expanded.filter((each) => each !== name) : [...expanded, name];
  }

  function pick(name: string) {
    worktrees.active = name;
    toggle(name);
  }

  function keydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      onclose();
    }
  }
</script>

<svelte:window onkeydown={keydown} />

<button type="button" class="scrim" aria-label="Close branches" data-testid="worktree-scrim" onclick={onclose}></button>
<Tooltip.Provider delayDuration={250}>
<section class="overlay" data-testid="worktree-panel" aria-label="Branches and worktrees">
  <header>
    <span class="title">Local</span>
    <label class="switch-row"><span>Worktree</span><span class="switch"><input type="checkbox" role="switch" bind:checked={asWorktree} aria-label="Worktree" data-testid="worktree-switch" /><span class="track"></span></span></label>
    <RailTip label="More" side="bottom"><button type="button" class="icon" aria-label="More" data-testid="worktree-more"><Ellipsis size={14} /></button></RailTip>
    <RailTip label="Close (Esc)" side="bottom"><button type="button" class="icon" aria-label="Close" data-testid="worktree-close" onclick={onclose}><X size={14} /></button></RailTip>
  </header>
  <div class="list" data-testid="worktree-list">
    {#each MOCK_BRANCHES as branch (branch.name)}
      {@const open = expanded.includes(branch.name)}
      <button type="button" class="branch" class:active={worktrees.active === branch.name} aria-expanded={open} data-testid="worktree-branch" data-branch={branch.name} onclick={() => pick(branch.name)}>
        <span class="chev">{#if open}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}</span>
        <GitBranch size={13} />
        <span class="name">{branch.name}</span>
        {#if branch.pr}<span class="pr" title="Open pull request" data-testid="worktree-pr"><GitPullRequest size={13} /></span>{/if}
      </button>
      {#if open}
        {#each branch.chats as chat (chat.title)}
          <div class="chat" data-testid="worktree-chat">
            <span class="chat-title">{chat.title}</span>
            {#if chat.state === ChatState.Running}<span class="run" data-testid="worktree-running"><WorkingDot /></span>{:else}<span class="age">{chat.age}</span>{/if}
          </div>
        {/each}
      {/if}
    {/each}
    <button type="button" class="branch closed" aria-expanded={closedOpen} data-testid="worktree-closed" onclick={() => (closedOpen = !closedOpen)}>
      <span class="chev">{#if closedOpen}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}</span>
      <span class="name plain">Closed {CLOSED_COUNT}</span>
    </button>
  </div>
</section>
</Tooltip.Provider>

<style>
  .scrim {
    position: fixed;
    z-index: 30;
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
    z-index: 31;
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
    height: 26px;
    padding: 0 8px 0 34px;
    border-radius: var(--ui-radius-sm);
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
</style>
