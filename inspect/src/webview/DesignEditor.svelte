<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { DesignEdit } from '@feega/live-edit/design-system';
  import type { DesignItem, Palette, Source } from '../messages';
  import { sourceOf } from './design-drift';
  import { affectedOf, editOf, placeOf, placeParts, placesLabel, seeMoreLabel, usesShown, USES_SHOWN, type Draft, type TokenChange } from './design-groups';
  import { valueIn } from './design-controls';
  import { EDITOR_SWATCH_PX } from './design-look';
  import DesignSample from './DesignSample.svelte';
  import TokenEditor from './TokenEditor.svelte';

  type Props = { item: DesignItem; mode: string; palette: Palette; onpreview: (value: string) => void; oncommit: (change: TokenChange) => void; onreplace: (edit: DesignEdit) => void; onopen: (at: Source) => void; onclose: () => void };

  let { item, mode, palette, onpreview, oncommit, onreplace, onopen, onclose }: Props = $props();

  const PART_LABEL: Record<string, string> = { size: 'Size', weight: 'Weight', leading: 'Line height' };

  let live = $state<string | null>(null);
  let draft = $state<Draft>({});
  let confirming = $state(false);
  let expanded = $state(false);

  $effect(() => {
    live = null;
    draft = item.parts ? { parts: { ...item.parts } } : { value: item.value };
    confirming = false;
  });

  const label = $derived(item.token ?? item.value);
  const shown = $derived(live ?? valueIn(item, mode));
  const modes = $derived(Object.entries(item.modes ?? {}));
  const pending = $derived(editOf(item, draft));
  const affected = $derived(affectedOf(item, pending.parts ?? {}));
  const partNames = $derived(Object.entries(item.parts ?? {}).filter(([, value]) => value).map(([name]) => name));

  const preview = (value: string) => ((live = value), onpreview(value));

  function setPart(part: string, value: string) {
    draft = { parts: { ...draft.parts, [part]: value } };
  }

  function replace() {
    onreplace(pending);
    confirming = false;
  }
</script>

<aside class="editor" data-testid="design-editor" data-id={item.id}>
  <header>
    <span class="title" data-testid="design-editor-name" title={label}>{label}</span>
    <button type="button" class="icon" title="Close" aria-label="Close editor" data-testid="design-close" onclick={onclose}><X size={14} strokeWidth={1.5} /></button>
  </header>

  <div class="body">
    <div class="preview" data-kind={item.kind}><DesignSample {item} value={shown} height={EDITOR_SWATCH_PX} /></div>

    {#if item.token}
      <TokenEditor {item} {mode} {palette} onpreview={preview} {oncommit} />
    {:else if item.parts}
      {#each partNames as part (part)}
        <label>{PART_LABEL[part] ?? part}<input type="text" value={draft.parts?.[part] ?? ''} oninput={(e) => setPart(part, e.currentTarget.value)} data-field={part} /></label>
      {/each}
    {:else}
      <label>Value<input type="text" bind:value={draft.value} data-field="value" /></label>
    {/if}

    {#if modes.length > 1}
      <ul class="modes">
        {#each modes as [name, value] (name)}
          <li data-testid="design-mode-value" data-active={name === mode}><span>{name}</span><code title={value}>{value}</code></li>
        {/each}
      </ul>
    {/if}

    {#if !item.token}
      {#if confirming}
        <p class="note" data-testid="design-affected">Replaces in {affected.length} place{affected.length === 1 ? '' : 's'}{item.count > item.uses.length ? ` (showing ${item.uses.length})` : ''}.</p>
        <div class="actions">
          <button type="button" class="primary" data-testid="design-confirm" onclick={replace}>Replace everywhere</button>
          <button type="button" class="link" onclick={() => (confirming = false)}>Cancel</button>
        </div>
      {:else}
        <div class="actions"><button type="button" class="primary" data-testid="design-apply" onclick={() => (confirming = true)}>Replace everywhere…</button></div>
      {/if}
    {:else}
      <p class="note">Edits the token where it is defined. Every place that uses it follows.</p>
    {/if}

    <section class="where" data-testid="design-where" data-expanded={expanded}>
      <h5>Used in {placesLabel(item.count)}</h5>
      <ul class="places">
        {#each usesShown(item.uses, expanded) as use (placeOf(use) + use.part)}
          {@const parts = placeParts(use)}
          <li data-testid="design-use">
            <button type="button" class="place" title={placeOf(use)} onclick={() => onopen(sourceOf(use))}><span class="dir">{parts.dir}</span><span class="file">{parts.name}</span><span class="tail">{parts.position}</span></button>
            <code title={use.text}>{use.text}</code>
          </li>
        {:else}
          <li class="muted">Not used yet</li>
        {/each}
      </ul>
      {#if item.uses.length > USES_SHOWN && !expanded}
        <button type="button" class="link" data-testid="design-see-more" onclick={() => (expanded = true)}>{seeMoreLabel(item.uses.length)}</button>
      {/if}
    </section>
  </div>
</aside>

<style>
  .editor {
    display: flex;
    flex: none;
    flex-direction: column;
    width: 300px;
    min-height: 0;
    border-left: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  header {
    display: flex;
    align-items: center;
    gap: 2px;
    height: 40px;
    padding: 0 var(--ui-space-3);
    border-bottom: 1px solid var(--ui-divider);
  }

  .title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-family: var(--ui-mono);
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .body {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--ui-space-3);
    min-height: 0;
    padding: var(--ui-space-3);
    overflow: auto;
  }

  .preview {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 88px;
    padding: var(--ui-space-3);
    overflow: hidden;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .preview[data-kind='colour'] {
    padding: 0;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  input {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    padding: 5px 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  input:hover {
    background: var(--ui-input-hover);
  }

  .modes,
  .places {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .modes li {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    color: var(--ui-text-3);
  }

  .modes li[data-active='true'] {
    color: var(--ui-text);
  }

  .modes span {
    width: 40px;
    flex: none;
  }

  code {
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text-3);
    font-family: var(--ui-mono);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .note,
  .muted {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  h5 {
    margin: 0 0 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .where {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }

  .places {
    align-self: stretch;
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
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .place:hover .file {
    text-decoration: underline;
  }

  .place .dir {
    flex: 0 1000 auto;
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text-3);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .place .file {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .place .tail {
    flex: none;
    color: var(--ui-text-2);
    white-space: nowrap;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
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
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    cursor: pointer;
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .icon:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }
</style>
