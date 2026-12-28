<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Cloud from '@lucide/svelte/icons/cloud';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Folder from '@lucide/svelte/icons/folder';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import Search from '@lucide/svelte/icons/search';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { onMount } from 'svelte';
  import { appOffers } from './app-offers.svelte';
  import { BringKind } from './home/bring';
  import { openBring } from './home/bring.svelte';
  import { DeskAct, DropPage as Page, SEARCH_ABOVE, ProjectKind, matching, type DeskBridge, type DeskState } from './project-menu';

  type Props = { desk: DeskBridge; snapshot: DeskState; onclose: () => void };

  type Row = { key: string; run: () => void };

  let { desk, snapshot, onclose }: Props = $props();

  let page = $state<Page>(Page.Root);
  let query = $state('');
  let cursor = $state(0);
  let box = $state<HTMLDivElement>();
  let search = $state<HTMLInputElement>();

  const recent = $derived(snapshot.projects.filter((one) => one.kind === ProjectKind.Recent));
  const searchable = $derived(recent.length > SEARCH_ABOVE);
  const shown = $derived(matching(recent, query));
  const rows = $derived<Row[]>(
    page === Page.Cloud
      ? [...snapshot.cloud.map((one) => ({ key: `cloud:${one.id}`, run: () => choose(() => desk.act(DeskAct.OpenCloud, one.id)) })), { key: 'cloud-all', run: () => choose(() => desk.act(DeskAct.CloudHome)) }]
      : [
          ...shown.map((one) => ({ key: `project:${one.key}`, run: () => choose(() => desk.act(DeskAct.Switch, one.key)) })),
          { key: 'folder', run: () => choose(() => desk.act(DeskAct.PickFolder)) },
          { key: 'cloud', run: () => ((page = Page.Cloud), (cursor = 0)) },
          { key: 'new', run: () => choose(() => desk.act(DeskAct.NewProduct)) },
          { key: 'clone', run: () => choose(() => openBring(BringKind.Clone)) }
        ]
  );

  function choose(act: () => unknown) {
    act();
    onclose();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      page === Page.Cloud ? ((page = Page.Root), (cursor = 0)) : onclose();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      cursor = (cursor + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      rows[cursor]?.run();
      return;
    }
    if (searchable && page === Page.Root && event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
      search?.focus();
    }
  }

  $effect(() => {
    query;
    cursor = 0;
  });

  $effect(() => {
    cursor < rows.length || (cursor = 0);
    box?.querySelector<HTMLElement>('[data-cursor=true]')?.scrollIntoView({ block: 'nearest' });
  });

  onMount(() => (searchable ? search?.focus() : box?.focus()));
</script>

<svelte:window onpointerdown={(event) => !(event.target as HTMLElement).closest('[data-testid=project-dropdown], [data-testid=rail-add]') && onclose()} />

<div class="fmenu dropdown" role="menu" tabindex="-1" bind:this={box} {onkeydown} data-testid="project-dropdown">
  {#if page === Page.Cloud}
    <div class="fm-head">
      <button type="button" class="fm-back" aria-label="Back" onclick={() => ((page = Page.Root), (cursor = 0))}><ArrowLeft size={18} /></button>
      <span>Cloud projects</span>
    </div>
    <div class="fm-group">
      {#each snapshot.cloud as one, at (one.id)}
        <button type="button" class="fm-row" role="menuitem" data-cursor={cursor === at} class:cursor={cursor === at} onmouseenter={() => (cursor = at)} onclick={() => rows[at].run()}>
          <Cloud size={18} /><span class="fm-name">{one.name}</span>
        </button>
      {/each}
      {#if snapshot.cloud.length === 0}
        <div class="fm-row empty">{snapshot.signedIn ? 'No Cloud projects yet' : 'Sign in to see your Cloud projects'}</div>
      {/if}
      <button type="button" class="fm-row" role="menuitem" data-cursor={cursor === snapshot.cloud.length} class:cursor={cursor === snapshot.cloud.length} onmouseenter={() => (cursor = snapshot.cloud.length)} onclick={() => rows[snapshot.cloud.length].run()}>
        <Cloud size={18} /><span class="fm-name">{snapshot.signedIn ? 'All Cloud projects' : 'Sign in on feega.app'}</span><span class="fm-value">opens the browser</span>
      </button>
    </div>
  {:else}
    {#if searchable}
      <div class="fm-group search">
        <label class="fm-row find"><Search size={18} /><input bind:this={search} bind:value={query} placeholder="Find a project" aria-label="Find a project" data-testid="project-search" /></label>
      </div>
    {/if}
    <div class="fm-group projects">
      {#each shown as one, at (one.key)}
        <button type="button" class="fm-row" role="menuitem" data-testid="project-row" data-cursor={cursor === at} class:cursor={cursor === at} onmouseenter={() => (cursor = at)} onclick={() => rows[at].run()}>
          <Folder size={18} /><span class="fm-name">{one.name}</span>
        </button>
      {/each}
      {#if shown.length === 0}<div class="fm-row empty">{query ? 'no project matches' : 'no recent projects'}</div>{/if}
    </div>
    <div class="fm-group">
      <button type="button" class="fm-row" role="menuitem" data-cursor={cursor === shown.length} class:cursor={cursor === shown.length} onmouseenter={() => (cursor = shown.length)} onclick={() => rows[shown.length].run()}><FolderOpen size={18} /><span class="fm-name">Open a folder</span></button>
      <button type="button" class="fm-row" role="menuitem" data-cursor={cursor === shown.length + 1} class:cursor={cursor === shown.length + 1} onmouseenter={() => (cursor = shown.length + 1)} onclick={() => rows[shown.length + 1].run()}><Cloud size={18} /><span class="fm-name">Cloud projects</span><span class="fm-value">{snapshot.signedIn ? snapshot.cloud.length : 'sign in'}</span><ChevronRight size={18} /></button>
      <button type="button" class="fm-row" role="menuitem" data-cursor={cursor === shown.length + 2} class:cursor={cursor === shown.length + 2} onmouseenter={() => (cursor = shown.length + 2)} onclick={() => rows[shown.length + 2].run()}><Sparkles size={18} /><span class="fm-name">New project</span></button>
      <button type="button" class="fm-row" role="menuitem" data-testid="project-clone" data-cursor={cursor === shown.length + 3} class:cursor={cursor === shown.length + 3} onmouseenter={() => (cursor = shown.length + 3)} onclick={() => rows[shown.length + 3].run()}><GitBranch size={18} /><span class="fm-name">Clone a repository</span></button>
    </div>
    {#if appOffers.apps.length > 1}
      <div class="fm-group">
        <button type="button" class="fm-row" role="menuitem" data-testid="project-app" onclick={() => ((appOffers.asked = true), onclose())}><Folder size={18} /><span class="fm-name">change app</span><span class="fm-value">{appOffers.apps.length} in this repository</span></button>
      </div>
    {/if}
  {/if}
</div>

<style>
  .dropdown {
    position: fixed;
    z-index: 80;
    top: 56px;
    left: 56px;
    width: 320px;
    margin: 0;
    box-sizing: border-box;
    max-height: min(70vh, 560px);
    overflow: auto;
    outline: none;
  }

  .fm-row.cursor {
    background: var(--sh-hover);
  }

  .empty {
    color: var(--ui-text-3);
    cursor: default;
  }

  .empty:hover {
    background: none;
  }

  .find input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    box-shadow: none;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--sh-t16);
  }

  .find {
    cursor: text;
    background: #232323;
  }
</style>
