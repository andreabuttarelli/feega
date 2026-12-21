<script lang="ts">
  import { Popover } from 'bits-ui';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import type { AgentDef } from '../agents/agent-def';
  import { slugOf } from '../agents/agent-def';
  import { AgentState, Reach, allows, stateOf } from '../agents/agent-state';
  import type { FoundView } from '../agents/agent-import/found';
  import type { ChatRow } from '../messages';
  import AgentAvatar from './AgentAvatar.svelte';
  import RailTip from './RailTip.svelte';
  import { Badge } from './agent-badge';
  import { appsLine, countTitle } from './agent-import-view';
  import { offWarning } from './agent-switch';
  import { MENU, STATE_LABEL, SEARCH_FROM, matches, sourceOf } from './agent-menu';

  type Props = { defs: AgentDef[]; chats: ChatRow[]; found: FoundView[]; ignored: FoundView[]; needsReply: string | null; onopen: (def: AgentDef) => void; onstate: (slug: string, state: AgentState) => void; onimport: (refs: string[]) => void; onskipimport: (refs: string[]) => void; onrestore: (refs: string[]) => void };

  const AVATAR_PX = 20;
  const AVATAR_PROVIDER = 'claude';
  const STATES = [AgentState.Active, AgentState.Hidden, AgentState.Off];

  let { defs, chats, found, ignored, needsReply, onopen, onstate, onimport, onskipimport, onrestore }: Props = $props();

  let open = $state(false);
  let query = $state('');
  let reviewing = $state<string | null>(null);
  let confirming = $state<string | null>(null);
  let showIgnored = $state(false);

  const total = $derived(defs.length + found.length);
  const searching = $derived(total > SEARCH_FROM);
  const mine = $derived(defs.filter((def) => matches(query, def.name, def.role)));
  const toImport = $derived(found.filter((each) => matches(query, each.name, each.description)));
  const hiddenAsks = $derived(defs.some((def) => def.slug === needsReply && !allows(def, Reach.InRail)));
  const refs = $derived(toImport.map((each) => each.ref));
  const tip = $derived(found.length > 0 ? countTitle(found.length) : MENU.title);

  function pick(def: AgentDef, state: AgentState) {
    if (state === stateOf(def)) {
      return;
    }
    if (state === AgentState.Off && offWarning(def.slug, def.name, chats)) {
      confirming = def.slug;

      return;
    }
    confirming = null;
    onstate(def.slug, state);
  }

  function review(ref: string, button: HTMLElement) {
    reviewing = reviewing === ref ? null : ref;
    const row = button.closest('li');
    setTimeout(() => row?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }

  const turnOff = (def: AgentDef) => {
    confirming = null;
    onstate(def.slug, AgentState.Off);
  };
</script>

<Popover.Root bind:open>
  <RailTip label={MENU.title} detail={found.length > 0 ? appsLine(found) : ''}>
    <Popover.Trigger class="more-trigger" aria-label={tip} data-testid="rail-agent-more">
      <Ellipsis size={16} />
      {#if found.length > 0}<span class="count" data-testid="agent-import-badge">{found.length}</span>{:else if hiddenAsks}<span class="ask-dot" data-testid="agent-more-dot"></span>{/if}
    </Popover.Trigger>
  </RailTip>
  <Popover.Portal>
    <Popover.Content class="review-popover agent-menu" side="right" align="end" sideOffset={8} collisionPadding={8} data-testid="agent-menu-popover">
      {#if searching}
        <input class="search" type="search" placeholder={MENU.search} aria-label={MENU.search} data-testid="agent-menu-search" bind:value={query} />
      {/if}
      <div class="scroll">
        <h4>{MENU.yours}</h4>
        <ul class="list" data-testid="agent-menu-yours">
          {#each mine as def (def.slug)}
            {@const state = stateOf(def)}
            {@const warning = confirming === def.slug ? offWarning(def.slug, def.name, chats) : null}
            <li class="row" class:off={state === AgentState.Off} data-testid="agent-menu-row" data-slug={def.slug} data-state={state}>
              <AgentAvatar seed={def.slug} provider={def.provider} label={def.provider} size={AVATAR_PX} badge={Badge.Hidden} />
              <button type="button" class="who" data-testid="agent-menu-open" onclick={() => onopen(def)}>
                <span class="name">{def.name}{#if def.slug === needsReply}<span class="ask-dot inline"></span>{/if}</span>
                <span class="meta">{def.role}</span>
                <span class="meta from">{sourceOf(def.source)}</span>
              </button>
              <span class="states" role="group" aria-label="State of {def.name}">
                {#each STATES as option (option)}
                  <button type="button" class="state" class:on={state === option} aria-pressed={state === option} data-testid="agent-state-{option}" onclick={() => pick(def, option)}>{STATE_LABEL[option]}</button>
                {/each}
              </span>
              {#if warning}
                <div class="warn" data-testid="agent-off-warning">
                  <p>{warning}</p>
                  <button type="button" class="mini primary" data-testid="agent-off-confirm" onclick={() => turnOff(def)}>Turn off</button>
                  <button type="button" class="mini" onclick={() => (confirming = null)}>Cancel</button>
                </div>
              {/if}
            </li>
          {/each}
        </ul>

        {#if found.length > 0 || ignored.length > 0}
          <h4>{MENU.toImport}{found.length > 0 ? ` (${found.length})` : ''}</h4>
          <p class="hint">{MENU.hint}</p>
          <ul class="list" data-testid="agent-menu-import">
            {#each toImport as each (each.ref)}
              <li class="row import" data-testid="agent-import-row" data-ref={each.ref}>
                <AgentAvatar seed={slugOf(each.name)} provider={AVATAR_PROVIDER} label={each.name} size={AVATAR_PX} badge={Badge.Hidden} />
                <button type="button" class="who" data-testid="agent-import-review" aria-expanded={reviewing === each.ref} onclick={(event) => review(each.ref, event.currentTarget)}>
                  <span class="name">{each.name}</span>
                  <span class="meta">{each.description}</span>
                  <span class="meta from">{each.appLabel}</span>
                </button>
                <button type="button" class="mini primary" data-testid="agent-import-add" onclick={() => onimport([each.ref])}>Import</button>
                <button type="button" class="mini" data-testid="agent-import-ignore" onclick={() => onskipimport([each.ref])}>Ignore</button>
                {#if reviewing === each.ref}
                  <dl class="detail" data-testid="agent-import-detail">
                    <dt>Description</dt><dd>{each.description || 'None'}</dd>
                    <dt>Model</dt><dd>{each.model ?? 'Not set'}</dd>
                    <dt>Tools</dt><dd>{each.tools?.join(', ') ?? 'Not set'}</dd>
                    <dt>Instructions</dt><dd><pre data-testid="agent-import-prompt">{each.prompt}</pre></dd>
                  </dl>
                {/if}
              </li>
            {/each}
          </ul>
          {#if toImport.length > 1}
            <div class="actions">
              <button type="button" class="mini primary" data-testid="agent-import-add-all" onclick={() => onimport(refs)}>Import all</button>
              <button type="button" class="mini" data-testid="agent-import-ignore-all" onclick={() => onskipimport(refs)}>Ignore all</button>
            </div>
          {/if}
          {#if ignored.length > 0}
            <button type="button" class="link" data-testid="agent-ignored-toggle" onclick={() => (showIgnored = !showIgnored)}>{showIgnored ? 'Hide' : 'Show'} {ignored.length} ignored</button>
            {#if showIgnored}
              <ul class="list" data-testid="agent-menu-ignored">
                {#each ignored as each (each.ref)}
                  <li class="row import">
                    <span class="who"><span class="name">{each.name}</span><span class="meta from">{each.appLabel}</span></span>
                    <button type="button" class="mini" data-testid="agent-import-restore" onclick={() => onrestore([each.ref])}>Find again</button>
                  </li>
                {/each}
              </ul>
            {/if}
          {/if}
        {/if}
      </div>
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>

<style>
  :global(.more-trigger) {
    position: relative;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  :global(.more-trigger:hover),
  :global(.more-trigger[data-state='open']) {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .count {
    position: absolute;
    top: -3px;
    right: -3px;
    min-width: 14px;
    height: 14px;
    padding: 0 3px;
    box-sizing: border-box;
    border-radius: 7px;
    background: var(--ui-accent);
    color: var(--ui-accent-text, #fff);
    font-size: 9px;
    line-height: 14px;
    text-align: center;
  }

  .ask-dot {
    position: absolute;
    top: 3px;
    right: 3px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ui-orange, #ff7a1a);
  }

  .ask-dot.inline {
    position: static;
    display: inline-block;
    margin-left: 6px;
  }

  :global(.agent-menu) {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 440px;
    max-width: calc(100vw - 16px);
    max-height: min(560px, calc(100vh - 16px));
  }

  .scroll {
    overflow-x: hidden;
    overflow-y: auto;
  }

  .search {
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  h4 {
    margin: 8px 0 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .hint {
    margin: 0 0 4px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 6px;
    border-radius: var(--ui-radius-sm);
  }

  .row:hover {
    background: var(--ui-input);
  }

  .row.off .who {
    opacity: 0.55;
  }

  .who {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  span.who {
    cursor: default;
  }

  .name {
    overflow: hidden;
    font-size: var(--ui-text-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .from {
    font-family: var(--ui-mono);
  }

  .states {
    display: inline-flex;
    padding: 2px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .state {
    height: 22px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-xs, 2px);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .state.on {
    background: var(--ui-accent-solid, var(--ui-accent));
    color: var(--ui-accent-ink, #fff);
  }

  .mini {
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .mini.primary {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .warn {
    display: flex;
    flex: 1 0 100%;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-orange, #ff7a1a) 14%, transparent);
  }

  .warn p {
    flex: 1 0 100%;
    margin: 0;
    font-size: var(--ui-text-xs);
  }

  .detail {
    display: grid;
    flex: 1 0 100%;
    grid-template-columns: 90px 1fr;
    gap: 4px 8px;
    margin: 0;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    font-size: var(--ui-text-xs);
  }

  .detail dt {
    color: var(--ui-text-3);
  }

  .detail dd {
    margin: 0;
    min-width: 0;
  }

  .detail pre {
    max-height: 200px;
    margin: 0;
    overflow: auto;
    font-family: var(--ui-mono);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .actions {
    display: flex;
    gap: 6px;
    margin-top: 6px;
  }

  .link {
    margin-top: 6px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-accent-text, var(--ui-accent));
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }
</style>
