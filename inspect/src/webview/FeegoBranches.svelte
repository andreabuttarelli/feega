<script lang="ts">
  import Columns2 from '@lucide/svelte/icons/columns-2';
  import CornerUpLeft from '@lucide/svelte/icons/corner-up-left';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import Plus from '@lucide/svelte/icons/plus';
  import WorkingDot from './WorkingDot.svelte';
  import { ai } from './ai-state.svelte';
  import { branch } from './branch-state.svelte';
  import { APART_LABEL, APART_PLACEHOLDER, BRING_LABEL, bringOf, compareOf, nameOf, othersOf } from './feego-branches';
  import { toHost } from './host';
  import { trees } from './worktree-panel.svelte';
  import { BranchOutcome, ToHost, type TreeRow } from '../messages';

  let { onclose }: { onclose: () => void } = $props();

  let apart = $state(false);
  let wish = $state('');

  const agent = $derived((ai.agents.find((each) => each.id === ai.agent) ?? ai.agents.find((each) => each.installed))?.id ?? null);
  const others = $derived(othersOf(trees.view));
  const bring = $derived(bringOf(trees.view));
  const loose = $derived((branch.view?.branches ?? []).filter((row) => !row.current && !trees.view?.trees.some((tree) => tree.branch === row.name)));
  const note = $derived(trees.note && trees.note.outcome !== BranchOutcome.Done ? trees.note.text : null);

  $effect(() => {
    toHost({ kind: ToHost.Trees });
    toHost({ kind: ToHost.GitBranches });
  });

  $effect(() => {
    if (trees.note?.outcome === BranchOutcome.Done && apart) {
      onclose();
    }
  });

  function start() {
    if (!agent || !wish.trim()) {
      return;
    }
    toHost({ kind: ToHost.TreeTask, prompt: wish, agent });
  }

  function open(path: string | null) {
    if (!path) {
      return;
    }
    toHost({ kind: ToHost.TreeOpen, path });
    onclose();
  }

  function compare(other: TreeRow) {
    const target = compareOf(trees.view, other);
    if (!target) {
      return;
    }
    trees.compare = target;
    onclose();
  }

  function bringBack() {
    if (!bring) {
      return;
    }
    trees.compare = bring;
    onclose();
  }

  function checkout(name: string) {
    toHost({ kind: ToHost.GitSwitch, name });
    onclose();
  }
</script>

<div class="fm-group" data-testid="fm-branches">
  {#if apart}
    <input class="fm-search" placeholder={APART_PLACEHOLDER} aria-label={APART_LABEL} data-testid="fm-apart-input" bind:value={wish} onkeydown={(e) => e.key === 'Enter' && start()} />
    <button type="button" class="fm-row fm-go" role="menuitem" data-testid="fm-apart-start" disabled={!agent || !wish.trim()} onclick={start}><span class="fm-name">start</span></button>
  {:else}
    <button type="button" class="fm-row" role="menuitem" data-testid="fm-apart" onclick={() => (apart = true)}><Plus size={20} /><span class="fm-name">{APART_LABEL}</span></button>
  {/if}
  {#if bring}
    <button type="button" class="fm-row" role="menuitem" data-testid="fm-bring" onclick={bringBack}><CornerUpLeft size={20} /><span class="fm-name">{BRING_LABEL}</span></button>
  {/if}
  {#if note}<p class="fm-note" data-testid="fm-branch-note">{note}</p>{/if}
</div>
{#if others.length}
  <p class="fm-sub">switch to</p>
  <div class="fm-group">
    {#each others as row (row.branch)}
      <div class="fm-chat">
        <button type="button" class="fm-row fm-chat-open" role="menuitem" data-testid="fm-switch" data-branch={row.branch} onclick={() => open(row.path)}><GitBranch size={20} /><span class="fm-name">{nameOf(row)}</span>{#if row.running}<WorkingDot />{/if}</button>
        <span class="fm-chat-tools"><button type="button" class="fm-chat-act" aria-label="compare {row.branch}" data-testid="fm-compare" onclick={() => compare(row)}><Columns2 size={16} /></button></span>
      </div>
    {/each}
  </div>
{/if}
{#if loose.length}
  <p class="fm-sub">other branches</p>
  <div class="fm-group">
    {#each loose as row (row.name)}
      <button type="button" class="fm-row" role="menuitem" data-testid="fm-checkout" data-branch={row.name} onclick={() => checkout(row.name)}><GitBranch size={20} /><span class="fm-name">{row.name}</span></button>
    {/each}
  </div>
{/if}
{#if !others.length && !loose.length}<p class="fm-note" data-testid="fm-branch-none">nothing else yet</p>{/if}
