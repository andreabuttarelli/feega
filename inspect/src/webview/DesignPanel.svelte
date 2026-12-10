<script lang="ts">
  import { Popover } from 'bits-ui';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import type { DesignEdit } from '@feega/live-edit/design-system';
  import { Kind } from '@feega/live-edit/design-kind';
  import type { DesignItem, Palette } from '../messages';
  import { affectedOf, editOf, groupsOf, placeOf, placesLabel, placeParts, seeMoreLabel, tokenEditOf, usesShown, USES_SHOWN, type Draft, type TokenChange } from './design-groups';
  import { modeOfTheme, valueIn } from './design-controls';
  import TokenEditor from './TokenEditor.svelte';
  import { tokenPreview } from './token-preview';

  type Props = { items: DesignItem[] | null; palette: Palette; theme: string; onedit: (edit: DesignEdit) => void; onopen: (at: string) => void; onpreview: (name: string, value: string | null) => void; onsettle: (name: string, value: string) => void };

  let { items, palette, theme, onedit, onopen, onpreview, onsettle }: Props = $props();

  const mode = $derived(modeOfTheme(theme));
  const previews = tokenPreview({ show: onpreview, release: (name) => onpreview(name, null), settle: onsettle });

  $effect(() => {
    items;
    previews.caughtUp();
  });

  function commitToken(item: DesignItem, change: TokenChange) {
    previews.show(item.token!, change.value);
    previews.save(item.token!);
    onedit(tokenEditOf(item, mode, change));
  }

  const PART_LABEL: Record<string, string> = { size: 'Size', weight: 'Weight', leading: 'Line height' };

  const groups = $derived(groupsOf(items ?? []));
  let openId = $state<string | null>(null);
  let draft = $state<Draft>({});
  let confirming = $state(false);
  let expandedId = $state<string | null>(null);

  const draftOf = (item: DesignItem): Draft => (item.parts ? { parts: { ...item.parts } } : { value: item.value });
  const labelOf = (item: DesignItem) => item.token ?? item.value;
  const partsOf = (item: DesignItem) => Object.entries(item.parts ?? {}).filter(([, value]) => value);
  const pending = (item: DesignItem) => editOf(item, draft);
  const affected = (item: DesignItem) => affectedOf(item, pending(item).parts ?? {});

  function setPart(part: string, value: string) {
    draft = { parts: { ...draft.parts, [part]: value } };
  }

  function toggle(item: DesignItem) {
    openId = openId === item.id ? null : item.id;
    draft = draftOf(item);
    confirming = false;
  }

  function apply() {
    confirming = true;
  }

  function confirm(item: DesignItem) {
    onedit(pending(item));
    confirming = false;
    openId = null;
  }
</script>

<div class="design" data-testid="design-panel">
  {#if items === null}
    <p class="empty loading" data-testid="design-loading"><span class="spin"><LoaderCircle size={14} /></span>Reading the project's colours, fonts and spacing</p>
  {:else if !groups.length}
    <p class="empty">No colours, fonts, spacing or shadows found in the project yet.</p>
  {/if}
  {#each groups as group (group.kind)}
    <section data-kind={group.kind}>
      <h4>{group.title} <span class="count">{group.items.length}</span></h4>
      {#each group.items as item (item.id)}
        <div class="item" data-testid="design-item" data-id={item.id}>
          {#if item.token}
            <Popover.Root onOpenChange={(open) => !open && previews.close(item.token!)}>
              <Popover.Trigger>
                {#snippet child({ props })}
                  <button {...props} type="button" class="head" data-testid="design-token">
                    {#if group.kind === Kind.Colour}<span class="swatch" style={`background:${valueIn(item, mode)}`}></span>{/if}
                    <span class="name">{labelOf(item)}</span>
                    <span class="value">{valueIn(item, mode)}</span>
                    <span class="uses">{placesLabel(item.count)}</span>
                  </button>
                {/snippet}
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content class="fill-popover token-popover" side="left" sideOffset={8} collisionPadding={8} data-testid="token-popover">
                  <header class="pop-head">{labelOf(item)}</header>
                  <TokenEditor {item} {mode} {palette} onpreview={(value) => previews.show(item.token!, value)} oncommit={(change) => commitToken(item, change)} />
                  <p class="note">Edits the token where it is defined. Every place that uses it follows.</p>
                  <div class="where" data-testid="design-where" data-expanded={expandedId === item.id}>
                    <ul class="places">
                      {#each usesShown(item.uses, expandedId === item.id) as use (placeOf(use) + use.part)}
                        {@const parts = placeParts(use)}
                        <li data-testid="design-use">
                          <button type="button" class="link place" title={placeOf(use)} onclick={() => onopen(placeOf(use))}><span class="dir">{parts.dir}</span><span class="name">{parts.name}</span><span class="tail">{parts.position}</span></button>
                          <code title={use.text}>{use.text}</code>
                        </li>
                      {:else}
                        <li class="muted">Not used yet</li>
                      {/each}
                    </ul>
                    {#if item.uses.length > USES_SHOWN && expandedId !== item.id}
                      <button type="button" class="link" data-testid="design-see-more" onclick={() => (expandedId = item.id)}>{seeMoreLabel(item.uses.length)}</button>
                    {/if}
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          {:else}
          <button type="button" class="head" aria-expanded={openId === item.id} onclick={() => toggle(item)}>
            {#if group.kind === Kind.Colour}<span class="swatch" style={`background:${item.value}`}></span>{/if}
            <span class="name">{labelOf(item)}</span>
            <span class="uses">{placesLabel(item.count)}</span>
          </button>
          {/if}
          {#if !item.token && openId === item.id}
            <div class="body">
              {#if item.parts}
                {#each partsOf(item) as [part] (part)}
                  <label class="field"><span>{PART_LABEL[part]}</span><input type="text" value={draft.parts?.[part] ?? ''} oninput={(e) => setPart(part, e.currentTarget.value)} data-field={part} /></label>
                {/each}
              {:else}
                <label class="field"><span>Value</span><input type="text" bind:value={draft.value} data-field="value" /></label>
              {/if}
              {#if confirming}
                <p class="note" data-testid="design-affected">Replaces in {affected(item).length} place{affected(item).length === 1 ? '' : 's'}{item.count > item.uses.length ? ` (showing ${item.uses.length})` : ''}:</p>
              {/if}
              {#if confirming}
                <ul class="places">
                  {#each affected(item) as use (placeOf(use))}
                    <li><button type="button" class="link" onclick={() => onopen(placeOf(use))}>{placeOf(use)}</button> <code>{use.text}</code></li>
                  {/each}
                </ul>
                <div class="actions">
                  <button type="button" class="primary" data-testid="design-confirm" onclick={() => confirm(item)}>Replace everywhere</button>
                  <button type="button" class="link" onclick={() => (confirming = false)}>Cancel</button>
                </div>
              {:else}
                <div class="actions">
                  <button type="button" class="primary" data-testid="design-apply" onclick={apply}>Replace everywhere…</button>
                </div>
                <h5>Where</h5>
                <ul class="places" data-testid="design-where">
                  {#each item.uses as use (placeOf(use) + use.part)}
                    <li><button type="button" class="link" onclick={() => onopen(placeOf(use))}>{placeOf(use)}</button> <code>{use.text}</code></li>
                  {:else}
                    <li class="muted">Not used yet</li>
                  {/each}
                </ul>
              {/if}
            </div>
          {/if}
        </div>
      {/each}
    </section>
  {/each}
</div>

<style>
  .design {
    display: flex;
    flex-direction: column;
    font-size: var(--ui-text-sm);
  }

  h4 {
    margin: 0;
    padding: 8px 12px;
    border-bottom: 1px solid var(--ui-divider);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  h5 {
    margin: 8px 0 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .count,
  .uses,
  .value,
  .muted {
    color: var(--ui-text-3);
    font-weight: 400;
  }

  .item {
    border-bottom: 1px solid var(--ui-divider);
  }

  .head {
    display: flex;
    width: 100%;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .swatch {
    width: 14px;
    height: 14px;
    flex: none;
    border: 1px solid var(--ui-divider);
    border-radius: 3px;
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 0 12px 12px;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .field span {
    width: 72px;
    color: var(--ui-text-2);
  }

  .field input {
    flex: 1;
    min-width: 0;
    padding: 4px 6px;
    border: 1px solid var(--ui-divider);
    border-radius: 4px;
    background: none;
    color: var(--ui-text);
    font: inherit;
  }

  .note,
  .empty {
    margin: 0;
    padding: 0;
    color: var(--ui-text-2);
  }

  .empty {
    padding: 12px;
  }

  .places {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .places code {
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text-3);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .places li {
    display: flex;
    min-width: 0;
    flex-direction: column;
  }

  .place {
    display: flex;
    min-width: 0;
    max-width: 100%;
  }

  .place .dir {
    flex: 0 1000 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .place .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .place .tail {
    flex: none;
    white-space: nowrap;
  }

  .where > .places {
    align-self: stretch;
    min-width: 0;
  }

  .where {
    display: flex;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    overflow: auto;
  }

  :global(.token-popover) {
    box-sizing: border-box;
    max-width: min(248px, calc(100vw - 16px));
    max-height: calc(100vh - 16px);
    overflow: hidden;
  }

  :global(.token-popover) > :not(.where) {
    flex: none;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .primary {
    padding: 4px 10px;
    border: 0;
    border-radius: 4px;
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    cursor: pointer;
  }

  .loading {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .spin {
    display: grid;
    animation: turn 1s linear infinite;
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }
</style>
