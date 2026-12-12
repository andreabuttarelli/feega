<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import Search from '@lucide/svelte/icons/search';
  import AgentAvatar from './AgentAvatar.svelte';
  import { ItemKind } from '../host/ai/transcript';
  import { ToHost } from '../messages';
  import AiPanel from './AiPanel.svelte';
  import SwarmTests from './SwarmTests.svelte';
  import { ThreadKind, filterThreads, threadsOf } from './agent-threads';
  import { ai } from './ai-state.svelte';
  import { chipView } from './ai-chip';
  import { dock } from './swarm-dock.svelte';
  import type { ComponentProps } from 'svelte';

  type Props = Pick<ComponentProps<typeof AiPanel>, 'context' | 'tohost' | 'capture' | 'onconnect'> & { onreveal: () => void };

  let { context, tohost, capture, onconnect, onreveal }: Props = $props();

  let query = $state('');
  let testOpen = $state<string | null>(null);

  const now = $derived(ai.chats.length || dock.runs.length ? Date.now() : 0);
  const lastText = $derived(ai.items.findLast((item) => item.kind === ItemKind.Agent)?.text ?? '');
  const open = $derived(ai.chat === null ? null : { chat: ai.chat, last: lastText });
  const rows = $derived(filterThreads(threadsOf(ai.chats, dock.runs, now, open), query));
  const chip = $derived(chipView(context));
  const run = $derived(dock.runs.find((each) => `test:${each.at}` === testOpen) ?? null);
  const agentLabel = $derived(ai.agents.find((agent) => agent.id === ai.agent)?.label ?? '');

  function pick(id: string, kind: ThreadKind) {
    if (kind === ThreadKind.Test) {
      testOpen = id;
      return;
    }
    testOpen = null;
    tohost({ kind: ToHost.AiOpen, chat: id });
  }

  function create() {
    const agent = ai.agent ?? ai.agents[0]?.id;
    testOpen = null;
    if (agent) {
      tohost({ kind: ToHost.AiStart, agent: agent as never });
    }
  }
</script>

<div class="screen" data-testid="agents-screen">
  <aside class="threads" data-testid="agent-threads">
    <div class="tools">
      <label class="search"><Search size={13} /><input type="search" placeholder="Search" aria-label="Search threads" data-testid="thread-search" bind:value={query} /></label>
      <button type="button" class="new" aria-label="New chat" data-testid="thread-new" onclick={create}><Plus size={15} /></button>
    </div>
    <ul>
      {#each rows as row (row.id)}
        <li>
          <button type="button" class="row" class:current={testOpen === null ? row.id === ai.chat : row.id === testOpen} data-testid="thread-row" data-kind={row.kind} onclick={() => pick(row.id, row.kind)}>
            <AgentAvatar seed={row.seed} provider={row.provider} label={row.provider} size={32} />
            <span class="text">
              <span class="line"><span class="title">{row.title}</span><span class="ago">{row.ago}</span></span>
              <span class="line"><span class="preview">{row.preview}</span>{#if row.running}<span class="running" data-testid="thread-running" title="Working"></span>{/if}</span>
            </span>
          </button>
        </li>
      {:else}
        <li class="none" data-testid="thread-none">{query ? 'No match.' : 'No threads yet.'}</li>
      {/each}
    </ul>
  </aside>

  <section class="center">
    {#if run}
      <SwarmTests />
    {:else}
      <AiPanel {context} {tohost} {capture} {onconnect} />
    {/if}
  </section>

  <aside class="side" data-testid="agent-context">
    {#if run}
      <h3>Test summary</h3>
      <p class="big" data-testid="context-run">{run.yes} of {run.total} would buy</p>
      <p class="muted">{run.names.join(', ')}</p>
    {:else}
      <h3>{agentLabel ? `${agentLabel} is working on` : 'Working on'}</h3>
      {#if chip}
        <div class="card" data-testid="context-element">
          <span class="name">{chip.name}</span>
          <span class="muted">{chip.place}</span>
          <button type="button" class="go" data-testid="context-go" onclick={onreveal}>Go to element</button>
        </div>
      {:else}
        <p class="muted" data-testid="context-none">Select an element to give the agent something to work on.</p>
      {/if}
    {/if}
  </aside>
</div>

<style>
  .screen {
    display: grid;
    grid-template-columns: 260px minmax(0, 1fr) 260px;
    width: 100%;
    max-width: none;
    height: 100%;
    min-height: 0;
  }

  .threads,
  .side {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow-y: auto;
    padding: 10px;
    gap: 8px;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .threads {
    border-right: 1px solid var(--ui-divider);
  }

  .side {
    border-left: 1px solid var(--ui-divider);
  }

  .center {
    display: flex;
    justify-content: center;
    min-width: 0;
    min-height: 0;
  }

  .center > :global(*) {
    width: 100%;
    max-width: 760px;
    min-height: 0;
  }

  .tools {
    display: flex;
    gap: 6px;
  }

  .search {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 6px;
    height: var(--ui-hit);
    padding: 0 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-3);
  }

  .search input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--ui-text);
    font: inherit;
  }

  .new {
    width: var(--ui-hit);
    height: var(--ui-hit);
    display: grid;
    place-items: center;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .new:hover,
  .row:hover {
    background: var(--ui-input-hover);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px;
    border: 0;
    border-radius: var(--ui-radius-md, var(--ui-radius-sm));
    background: transparent;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row.current {
    background: var(--ui-input-hover);
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .line {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .title,
  .preview {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .title {
    font-weight: 500;
    color: var(--ui-text);
  }

  .preview,
  .ago,
  .muted,
  .none {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .running {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--ui-success, #30d158);
    animation: pulse 1.2s ease-in-out infinite;
  }

  @keyframes pulse {
    50% {
      opacity: 0.3;
    }
  }

  h3 {
    margin: 0;
    font-size: var(--ui-text-xs);
    font-weight: 600;
    color: var(--ui-text-3);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px;
    border-radius: var(--ui-radius-md, var(--ui-radius-sm));
    background: var(--ui-input);
  }

  .name {
    font-weight: 500;
  }

  .go {
    margin-top: 6px;
    height: var(--ui-hit);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    cursor: pointer;
  }

  .go:hover {
    background: var(--ui-accent);
    color: #fff;
  }

  .big {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
  }
</style>
