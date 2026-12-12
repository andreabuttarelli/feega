<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Plus from '@lucide/svelte/icons/plus';
  import Search from '@lucide/svelte/icons/search';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { onMount } from 'svelte';
  import { ItemKind } from '../host/ai/transcript';
  import { ToHost } from '../messages';
  import { QUICK_ASK_SLUG, newAgent, type AgentDef } from '../agents/agent-def';
  import AgentAvatar from './AgentAvatar.svelte';
  import AiPanel from './AiPanel.svelte';
  import SwarmTests from './SwarmTests.svelte';
  import { ThreadKind, agentRows, filterAgents, filterThreads, loose, threadsOf } from './agent-threads';
  import { QUICK_ACTIONS } from './agent-actions';
  import { ai } from './ai-state.svelte';
  import { chipView } from './ai-chip';
  import { agoOf } from './ai-view';
  import { roster } from './roster.svelte';
  import { dock } from './swarm-dock.svelte';
  import type { ComponentProps } from 'svelte';

  type Props = Pick<ComponentProps<typeof AiPanel>, 'context' | 'tohost' | 'capture' | 'onconnect'> & { onreveal: () => void; onflows?: () => void; fileOf?: (route: string) => string | null };

  let { context, tohost, capture, onconnect, onreveal, onflows = () => undefined, fileOf = () => null }: Props = $props();

  let query = $state('');
  let testOpen = $state<string | null>(null);
  let picked = $state<string | null>(null);
  let opened = $state<Record<string, boolean>>({});

  const now = $derived(ai.chats.length || dock.runs.length ? Date.now() : 0);
  const lastText = $derived(ai.items.findLast((item) => item.kind === ItemKind.Agent)?.text ?? '');
  const open = $derived(ai.chat === null ? null : { chat: ai.chat, last: lastText });
  const agents = $derived(filterAgents(agentRows(roster.defs, ai.chats, now), query));
  const others = $derived(filterThreads(threadsOf(loose(ai.chats), dock.runs, now, open), query));
  const chatSlug = $derived(ai.chats.find((chat) => chat.id === ai.chat)?.slug ?? null);
  const slug = $derived(testOpen !== null ? null : (picked ?? chatSlug));
  const def = $derived(roster.defs.find((each) => each.slug === slug) ?? null);
  const chip = $derived(chipView(context));
  const run = $derived(dock.runs.find((each) => `test:${each.at}` === testOpen) ?? null);
  const providers = $derived(ai.agents.filter((agent) => agent.installed));

  let waiting = $state<{ before: string | null; prompt: string } | null>(null);

  onMount(() => tohost({ kind: ToHost.AgentDefsList }));

  $effect(() => {
    if (waiting === null || ai.chat === null || ai.chat === waiting.before) {
      return;
    }
    const { prompt } = waiting;
    waiting = null;
    tohost({ kind: ToHost.AiSend, text: prompt, context: null, images: [] });
  });

  function askAgent(prompt: string) {
    const target = roster.defs.find((each) => each.slug === QUICK_ASK_SLUG) ?? roster.defs[0];
    if (!target) {
      void navigator.clipboard.writeText(prompt);
      return;
    }
    testOpen = null;
    picked = target.slug;
    waiting = { before: ai.chat, prompt };
    tohost({ kind: ToHost.AiStart, agent: target.provider as never, slug: target.slug });
  }

  function pickAgent(row: (typeof agents)[number]) {
    testOpen = null;
    picked = row.slug;
    const latest = row.chats[0];
    if (latest) {
      tohost({ kind: ToHost.AiOpen, chat: latest.id });
      return;
    }
    tohost({ kind: ToHost.AiStart, agent: row.provider as never, slug: row.slug });
  }

  function pickChat(id: string) {
    testOpen = null;
    picked = null;
    tohost({ kind: ToHost.AiOpen, chat: id });
  }

  function pickThread(id: string, kind: ThreadKind) {
    if (kind === ThreadKind.Test) {
      testOpen = id;
      return;
    }
    pickChat(id);
  }

  function create() {
    const added = newAgent(roster.defs.map((each) => each.slug));
    tohost({ kind: ToHost.AgentDefSave, agent: added });
    testOpen = null;
    picked = added.slug;
  }

  function save(next: AgentDef) {
    tohost({ kind: ToHost.AgentDefSave, agent: next });
  }

  function remove(target: AgentDef) {
    tohost({ kind: ToHost.AgentDefRemove, slug: target.slug });
    picked = null;
  }

  function fresh(target: AgentDef) {
    picked = target.slug;
    tohost({ kind: ToHost.AiStart, agent: target.provider as never, slug: target.slug });
  }

  function ask(prompt: string) {
    ai.draft = prompt;
  }
</script>

<div class="screen" data-testid="agents-screen">
  <aside class="threads" data-testid="agent-threads">
    <div class="tools">
      <label class="search"><Search size={13} /><input type="search" placeholder="Search" aria-label="Search agents" data-testid="thread-search" bind:value={query} /></label>
      <button type="button" class="new" aria-label="New agent" data-testid="agent-new" onclick={create}><Plus size={15} /></button>
    </div>
    <ul>
      {#each agents as row (row.slug)}
        <li>
          <div class="row" class:current={slug === row.slug} data-testid="agent-row" data-slug={row.slug}>
            <button type="button" class="main" onclick={() => pickAgent(row)}>
              <AgentAvatar seed={row.slug} provider={row.provider} label={row.provider} size={32} />
              <span class="text">
                <span class="line"><span class="title">{row.name}</span><span class="ago">{row.ago}</span></span>
                <span class="line"><span class="preview">{row.preview}</span>{#if row.running}<span class="running" data-testid="thread-running" title="Working"></span>{/if}</span>
              </span>
            </button>
            {#if row.chats.length > 1}
              <button type="button" class="fold" class:on={opened[row.slug]} aria-label="Older chats" data-testid="agent-fold" onclick={() => (opened[row.slug] = !opened[row.slug])}><ChevronRight size={12} /></button>
            {/if}
          </div>
          {#if opened[row.slug]}
            <ul class="older" data-testid="agent-older">
              {#each row.chats.slice(1) as chat (chat.id)}
                <li><button type="button" class="old" class:current={chat.id === ai.chat} data-testid="agent-old-chat" onclick={() => pickChat(chat.id)}><span class="title">{chat.title || 'New chat'}</span><span class="ago">{agoOf(now, chat.updatedAt)}</span></button></li>
              {/each}
            </ul>
          {/if}
        </li>
      {:else}
        <li class="none" data-testid="thread-none">{query ? 'No match.' : 'No agents yet.'}</li>
      {/each}
    </ul>

    {#if others.length}
      <h3>Chats and tests</h3>
      <ul>
        {#each others as row (row.id)}
          <li>
            <button type="button" class="row main" class:current={testOpen === null ? row.id === ai.chat && slug === null : row.id === testOpen} data-testid="thread-row" data-kind={row.kind} onclick={() => pickThread(row.id, row.kind)}>
              <AgentAvatar seed={row.seed} provider={row.provider} label={row.provider} size={32} />
              <span class="text">
                <span class="line"><span class="title">{row.title}</span><span class="ago">{row.ago}</span></span>
                <span class="line"><span class="preview">{row.preview}</span>{#if row.running}<span class="running" title="Working"></span>{/if}</span>
              </span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </aside>

  <section class="center">
    {#if run}
      <SwarmTests onask={askAgent} {fileOf} />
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
      {#if def}
        <h3>{def.name}</h3>
        <label class="field">Name<input type="text" value={def.name} data-testid="def-name" onchange={(e) => save({ ...def, name: e.currentTarget.value.trim() || def.name })} /></label>
        <label class="field">Role<input type="text" value={def.role} data-testid="def-role" onchange={(e) => save({ ...def, role: e.currentTarget.value })} /></label>
        <label class="field">Runs on
          <select value={def.provider} data-testid="def-provider" onchange={(e) => save({ ...def, provider: e.currentTarget.value })}>
            {#each providers as provider (provider.id)}<option value={provider.id}>{provider.label}</option>{/each}
            {#if !providers.some((provider) => provider.id === def.provider)}<option value={def.provider}>{def.provider}</option>{/if}
          </select>
        </label>
        <label class="field">Instructions<textarea rows="7" value={def.instructions} data-testid="def-instructions" onchange={(e) => save({ ...def, instructions: e.currentTarget.value })}></textarea></label>
        <h3>Quick actions</h3>
        <div class="actions">
          {#each QUICK_ACTIONS as action (action.label)}
            <button type="button" class="go" data-testid="quick-action" onclick={() => ask(action.prompt)}>{action.label}</button>
          {/each}
          <button type="button" class="go" data-testid="agent-fresh" onclick={() => fresh(def)}>New chat</button>
          <button type="button" class="go" onclick={onflows}>Open Flows</button>
        </div>
      {/if}
      <h3>Working on</h3>
      {#if chip}
        <div class="card" data-testid="context-element">
          <span class="name">{chip.name}</span>
          <span class="muted">{chip.place}</span>
          <button type="button" class="go" data-testid="context-go" onclick={onreveal}>Go to element</button>
        </div>
      {:else}
        <p class="muted" data-testid="context-none">Select an element to give the agent something to work on.</p>
      {/if}
      {#if def}<button type="button" class="del" data-testid="agent-delete" onclick={() => remove(def)}><Trash2 size={12} /> Delete agent</button>{/if}
    {/if}
  </aside>
</div>

<style>
  .screen {
    display: grid;
    grid-template-columns: 260px minmax(0, 1fr) 280px;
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
    min-width: 0;
    min-height: 0;
  }

  .center > :global(*) {
    width: 100%;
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

  .search input,
  .field input,
  .field select,
  .field textarea {
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--ui-text);
    font: inherit;
  }

  .search input {
    flex: 1;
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
  .main:hover,
  .old:hover {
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
    border-radius: var(--ui-radius-sm);
  }

  .row.current,
  .old.current {
    background: var(--ui-input-hover);
  }

  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }

  .fold {
    width: 22px;
    height: 22px;
    display: grid;
    place-items: center;
    border: 0;
    background: transparent;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .fold.on :global(svg) {
    transform: rotate(90deg);
  }

  .older {
    padding-left: 50px;
  }

  .old {
    width: 100%;
    display: flex;
    gap: 6px;
    padding: 5px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: transparent;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-align: left;
    cursor: pointer;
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
    margin: 4px 0 0;
    font-size: var(--ui-text-xs);
    font-weight: 600;
    color: var(--ui-text-3);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .field input,
  .field select,
  .field textarea {
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    font-size: var(--ui-text-sm);
    resize: vertical;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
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
    height: var(--ui-hit);
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    cursor: pointer;
  }

  .card .go {
    margin-top: 6px;
  }

  .go:hover {
    background: var(--ui-accent);
    color: #fff;
  }

  .del {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: auto;
    border: 0;
    background: transparent;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .big {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
  }
</style>
