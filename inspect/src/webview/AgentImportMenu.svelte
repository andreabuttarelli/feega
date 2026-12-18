<script lang="ts">
  import { Popover } from 'bits-ui';
  import { slugOf } from '../agents/agent-def';
  import type { FoundView } from '../agents/agent-import/found';
  import AgentAvatar from './AgentAvatar.svelte';
  import RailTip from './RailTip.svelte';
  import { Badge } from './agent-badge';
  import { appsLine, countTitle, groupsOf, previewOf } from './agent-import-view';

  type Props = { found: FoundView[]; onadd: (refs: string[]) => void; onignore: (refs: string[]) => void };

  const GRID_AVATAR_PX = 13;
  const ROW_AVATAR_PX = 20;
  const AVATAR_PROVIDER = 'claude';

  let { found, onadd, onignore }: Props = $props();

  let open = $state(false);

  const refs = $derived(found.map((each) => each.ref));
  const groups = $derived(groupsOf(found));
</script>

{#if found.length > 0}
  <Popover.Root bind:open>
    <RailTip label={countTitle(found.length)} detail={appsLine(found)}>
      <Popover.Trigger class="import-trigger" aria-label={countTitle(found.length)} data-testid="rail-agent-import">
        <span class="grid" aria-hidden="true">
          {#each previewOf(found) as name (name)}
            <span data-testid="agent-import-avatar"><AgentAvatar seed={slugOf(name)} provider={AVATAR_PROVIDER} label={name} size={GRID_AVATAR_PX} badge={Badge.Hidden} /></span>
          {/each}
        </span>
        <span class="count" data-testid="agent-import-badge">{found.length}</span>
      </Popover.Trigger>
    </RailTip>
    <Popover.Portal>
      <Popover.Content class="review-popover import-popover" side="right" align="start" sideOffset={8} data-testid="agent-import-popover">
        <h3 data-testid="agent-import-title">{countTitle(found.length)}</h3>
        <p class="hint">Feega keeps a link to each file. Your originals stay where they are.</p>
        {#each groups as group (group.title)}
          <h4>{group.title}</h4>
          <ul class="list">
            {#each group.rows as each (each.ref)}
              <li class="row" data-testid="agent-import-row" data-ref={each.ref}>
                <AgentAvatar seed={slugOf(each.name)} provider={AVATAR_PROVIDER} label={each.name} size={ROW_AVATAR_PX} badge={Badge.Hidden} />
                <span class="grow"><span class="name">{each.name}</span><span class="meta">{each.appLabel}</span></span>
                <button type="button" class="mini primary" data-testid="agent-import-add" onclick={() => onadd([each.ref])}>Add</button>
                <button type="button" class="mini" data-testid="agent-import-ignore" onclick={() => onignore([each.ref])}>Ignore</button>
              </li>
            {/each}
          </ul>
        {/each}
        <div class="actions">
          <button type="button" class="primary" data-testid="agent-import-add-all" onclick={() => onadd(refs)}>Add all</button>
          <button type="button" data-testid="agent-import-ignore-all" onclick={() => onignore(refs)}>Ignore all</button>
        </div>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
{/if}

<style>
  :global(.import-trigger) {
    position: relative;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-md, 8px);
    background: none;
    cursor: pointer;
  }

  :global(.import-trigger:hover),
  :global(.import-trigger[data-state='open']) {
    background: var(--ui-input);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(2, 13px);
    gap: 2px;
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

  :global(.import-popover) {
    box-sizing: border-box;
    width: 360px;
    max-width: calc(100vw - 16px);
    gap: 4px;
  }

  h3 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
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
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .list {
    display: flex;
    flex-direction: column;
    max-height: 220px;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 6px;
    border-radius: var(--ui-radius-sm);
  }

  .row:hover {
    background: var(--ui-input);
  }

  .grow {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .mini,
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

  .row:hover .mini:not(.primary) {
    background: var(--ui-hover);
  }

  .primary {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .actions {
    display: flex;
    gap: 6px;
    margin-top: 8px;
  }
</style>
