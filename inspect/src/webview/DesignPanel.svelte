<script lang="ts">
  import type { DesignEdit } from '@feega/live-edit/design-system';
  import { Kind } from '@feega/live-edit/design-kind';
  import type { DesignItem } from '../messages';
  import { affectedOf, editOf, groupsOf, placeOf, placesLabel, type Draft } from './design-groups';

  type Props = { items: DesignItem[]; onedit: (edit: DesignEdit) => void; onopen: (at: string) => void };

  let { items, onedit, onopen }: Props = $props();

  const PART_LABEL: Record<string, string> = { size: 'Size', weight: 'Weight', leading: 'Line height' };

  const groups = $derived(groupsOf(items));
  let openId = $state<string | null>(null);
  let draft = $state<Draft>({});
  let confirming = $state(false);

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

  function apply(item: DesignItem) {
    if (item.token) {
      onedit(pending(item));
      return;
    }
    confirming = true;
  }

  function confirm(item: DesignItem) {
    onedit(pending(item));
    confirming = false;
    openId = null;
  }
</script>

<div class="design" data-testid="design-panel">
  {#if !groups.length}
    <p class="empty">No colours, fonts, spacing or shadows found in the project yet.</p>
  {/if}
  {#each groups as group (group.kind)}
    <section data-kind={group.kind}>
      <h4>{group.title} <span class="count">{group.items.length}</span></h4>
      {#each group.items as item (item.id)}
        <div class="item" data-testid="design-item" data-id={item.id}>
          <button type="button" class="head" aria-expanded={openId === item.id} onclick={() => toggle(item)}>
            {#if group.kind === Kind.Colour}<span class="swatch" style={`background:${item.value}`}></span>{/if}
            <span class="name">{labelOf(item)}</span>
            {#if item.token}<span class="value">{item.value}</span>{/if}
            <span class="uses">{placesLabel(item.count)}</span>
          </button>
          {#if openId === item.id}
            <div class="body">
              {#if item.parts}
                {#each partsOf(item) as [part] (part)}
                  <label class="field"><span>{PART_LABEL[part]}</span><input type="text" value={draft.parts?.[part] ?? ''} oninput={(e) => setPart(part, e.currentTarget.value)} data-field={part} /></label>
                {/each}
              {:else}
                <label class="field"><span>Value</span><input type="text" bind:value={draft.value} data-field="value" /></label>
              {/if}
              {#if item.token}
                <p class="note">Edits the token once, where it is defined. Every place that uses it follows.</p>
              {:else if confirming}
                <p class="note" data-testid="design-affected">Replaces in {affected(item).length} place{affected(item).length === 1 ? '' : 's'}{item.count > item.uses.length ? ` (showing ${item.uses.length})` : ''}:</p>
              {/if}
              {#if confirming && !item.token}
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
                  <button type="button" class="primary" data-testid="design-apply" onclick={() => apply(item)}>{item.token ? 'Save token' : 'Replace everywhere…'}</button>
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
    color: var(--ui-text-3);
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
</style>
