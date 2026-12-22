<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import PanelRight from '@lucide/svelte/icons/panel-right';
  import { bodyOf, withBody } from '@feega/md-collections/frontmatter';
  import { FieldType, isRows, type CollectionView, type Entry, type Field, type Row, type Value } from '@feega/md-collections/types';
  import BodyEditor from './BodyEditor.svelte';
  import Skeleton from './Skeleton.svelte';
  import RowsField from './RowsField.svelte';
  import Thumb from './Thumb.svelte';
  import { SkeletonShape } from './skeleton';
  import type { CollectionsPort } from './port';
  import { Saving, applyField, draftControl, fieldsFor, previewPath, valueOf, withDraft } from './model';

  type Props = { port: CollectionsPort; collection: CollectionView; entry: Entry; previewBase: string | null; onclose: () => void; ondeleted: () => void };

  let { port, collection, entry, previewBase, onclose, ondeleted }: Props = $props();

  const SAVE_MS = 500;
  const RETRY_MS = 3000;
  const DATE_LENGTH = 10;
  const SAVED_LABEL: Record<Saving, string> = { [Saving.Idle]: '', [Saving.Pending]: 'Saving', [Saving.Saved]: 'Saved', [Saving.Failed]: 'Not saved' };

  let text = $state<string | null>(null);
  let problem = $state('');
  let saving = $state(Saving.Idle);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest = 0;
  let preview = $state(false);
  let confirming = $state(false);
  let picker = $state<HTMLInputElement | null>(null);
  let pickFor = '';

    const draft = $derived(text === null ? null : draftControl(collection, text));
  const fields = $derived(text === null ? [] : fieldsFor(collection, text).filter((field) => field.key !== draft?.key));
  const route = $derived(previewPath(collection.route, entry.slug));
  const previewUrl = $derived(previewBase && route ? `${previewBase.replace(/\/$/, '')}${route}` : null);

  async function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (text === null) {
      return;
    }
    const mine = ++latest;
    const done = await port.save(entry.path, text);
    if (mine !== latest) {
      return;
    }
    saving = done.ok ? (timer ? Saving.Pending : Saving.Saved) : Saving.Failed;
    problem = done.ok ? '' : done.error;
    done.ok || (timer = setTimeout(() => void flush(), RETRY_MS));
  }

  function changed(next: string) {
    text = next;
    saving = Saving.Pending;
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), SAVE_MS);
  }

  function setField(key: string, value: Exclude<Value, { raw: string }>) {
    text !== null && changed(applyField(text, key, value));
  }

  function setDate(key: string, value: string) {
    const was = text === null ? '' : String(valueOf(text, key) ?? '');
    const rest = was.length > DATE_LENGTH ? was.slice(DATE_LENGTH) : '';
    setField(key, value === '' ? '' : `${value}${rest}`);
  }

  const asText = (key: string): string => {
    const value = text === null ? undefined : valueOf(text, key);

    return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  };

  const asTags = (key: string): string => {
    const value = text === null ? undefined : valueOf(text, key);

    return Array.isArray(value) ? value.join(', ') : '';
  };

  const asRows = (key: string): Row[] => {
    const value = text === null ? undefined : valueOf(text, key);

    return isRows(value) ? value : [];
  };

  const asBool = (key: string): boolean => (text === null ? false : valueOf(text, key) === true);

  const thumbOf = async (src: string): Promise<string | null> => {
    if (!src.startsWith('/')) {
      return src;
    }

    return port.image ? port.image(src) : `${previewBase ?? ''}${src}`;
  };

  async function chosen(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const url = file && port.upload ? await port.upload(file) : null;
    url && setField(pickFor, url);
  }

  async function erase() {
    const done = await port.remove(entry.path);
    if (!done.ok) {
      problem = done.error;
      confirming = false;
      return;
    }
    clearTimeout(timer);
    text = null;
    ondeleted();
  }

  const label = (field: Field) => field.key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());

  let failed = $state('');

  function load() {
    failed = '';
    port
      .read(entry.path)
      .then((loaded) => (text = loaded))
      .catch((error: Error) => (failed = error.message));
  }

  onMount(load);

  onDestroy(() => {
    timer && void flush();
  });
</script>

<section class="editor" data-testid="entry-editor" data-path={entry.path}>
  <header>
    <button type="button" class="back" data-testid="entry-back" onclick={() => (timer ? void flush().then(onclose) : onclose())}><ArrowLeft size={14} />{collection.name}</button>
    <span class="status" data-testid="entry-status" data-state={saving}>{SAVED_LABEL[saving]}</span>
    <span class="spacer"></span>
    {#if draft && text !== null}
      <label class="draft" data-testid="draft-toggle"><input type="checkbox" checked={draft.on} onchange={(e) => changed(withDraft(text!, draft, e.currentTarget.checked))} />Draft</label>
    {/if}
    <button type="button" class="icon" class:on={preview} title={previewUrl ? 'Preview' : 'No page found for this collection'} disabled={!previewUrl} data-testid="entry-preview-toggle" onclick={() => (preview = !preview)}><PanelRight size={14} /></button>
    {#if confirming}
      <span class="confirm" data-testid="delete-confirm">Delete this entry?
        <button type="button" class="danger" data-testid="delete-yes" onclick={() => void erase()}>Delete</button>
        <button type="button" onclick={() => (confirming = false)}>Cancel</button>
      </span>
    {:else}
      <button type="button" class="icon" title="Delete" aria-label="Delete entry" data-testid="entry-delete" onclick={() => (confirming = true)}><Trash2 size={14} /></button>
    {/if}
  </header>

  {#if problem}<p class="problem" data-testid="entry-problem">{problem}</p>{/if}

  {#if text === null}
    {#if failed}
      <div class="failed" data-testid="entry-error" role="alert">
        <p>{failed}</p>
        <button type="button" data-testid="entry-retry" onclick={load}>Try again</button>
      </div>
    {:else}
      <Skeleton shape={SkeletonShape.Editor} />
    {/if}
  {:else}
    <div class="split" data-preview={preview && previewUrl !== null}>
      <div class="scroll">
        <div class="page">
          <h1>{asText('title') || asText('name') || entry.title}</h1>
          <div class="fields" data-testid="entry-fields">
            {#each fields as field (field.key)}
              <div class="ef" data-type={field.type} data-key={field.key}>
                <span class="name" role="presentation">{label(field)}{#if field.required}<i title="Required">*</i>{/if}</span>
                {#if field.type === FieldType.LongText}
                  <textarea rows="3" value={asText(field.key)} oninput={(e) => setField(field.key, e.currentTarget.value)}></textarea>
                {:else if field.type === FieldType.Date}
                  <input type="date" value={asText(field.key).slice(0, DATE_LENGTH)} oninput={(e) => setDate(field.key, e.currentTarget.value)} />
                {:else if field.type === FieldType.Number}
                  <input type="number" value={asText(field.key)} oninput={(e) => setField(field.key, e.currentTarget.value === '' ? '' : Number(e.currentTarget.value))} />
                {:else if field.type === FieldType.Boolean}
                  <input type="checkbox" checked={asBool(field.key)} onchange={(e) => setField(field.key, e.currentTarget.checked)} />
                {:else if field.type === FieldType.Enum}
                  <select value={asText(field.key)} onchange={(e) => setField(field.key, e.currentTarget.value)}>
                    {#if !field.options?.includes(asText(field.key))}<option value={asText(field.key)}>{asText(field.key) || 'Choose'}</option>{/if}
                    {#each field.options ?? [] as option (option)}<option value={option}>{option}</option>{/each}
                  </select>
                {:else if field.type === FieldType.Rows}
                  <RowsField rows={asRows(field.key)} onchange={(rows) => setField(field.key, rows)} />
                {:else if field.type === FieldType.Tags}
                  <input placeholder="one, two, three" value={asTags(field.key)} onchange={(e) => setField(field.key, e.currentTarget.value.split(',').map((tag) => tag.trim()).filter((tag) => tag !== ''))} />
                {:else if field.type === FieldType.Image}
                  <span class="picture">
                    {#if asText(field.key)}<Thumb src={asText(field.key)} resolve={thumbOf} />{/if}
                    <input placeholder="Image address" value={asText(field.key)} oninput={(e) => setField(field.key, e.currentTarget.value)} />
                    {#if port.upload}<button type="button" class="pick" data-testid="field-upload" onclick={() => ((pickFor = field.key), picker?.click())}>Upload</button>{/if}
                  </span>
                {:else}
                  <input value={asText(field.key)} oninput={(e) => setField(field.key, e.currentTarget.value)} />
                {/if}
              </div>
            {/each}
          </div>
          <input bind:this={picker} type="file" accept="image/*" hidden onchange={chosen} />

          {#key entry.path}
            <BodyEditor body={bodyOf(text)} base={previewBase ?? ''} onbody={(body) => changed(withBody(text!, body))} upload={port.upload} />
          {/key}
        </div>
      </div>
      {#if preview && previewUrl}
        <iframe class="frame" src={previewUrl} title="Preview of {entry.title}" data-testid="entry-preview"></iframe>
      {/if}
    </div>
  {/if}
</section>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    color: var(--ui-text);
    font-size: var(--ui-text-md);
  }

  header {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    height: 40px;
    padding: 0 14px 0 16px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .spacer {
    flex: 1;
  }

  .back,
  .icon,
  .confirm button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .icon {
    width: 28px;
    padding: 0;
    justify-content: center;
  }

  .icon.on {
    background: color-mix(in srgb, var(--ui-accent) 16%, transparent);
    color: var(--ui-accent);
  }

  .icon:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .back:hover,
  .icon:hover:not(:disabled) {
    color: var(--ui-text);
  }

  .status {
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }

  .status[data-state='failed'] {
    color: var(--ui-orange);
  }

  .draft {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .confirm {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .confirm .danger {
    background: var(--ui-orange);
    color: #111;
  }

  .split {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    flex: 1;
    min-height: 0;
  }

  .split[data-preview='true'] {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .scroll {
    min-height: 0;
    overflow: auto;
  }

  .page {
    max-width: 760px;
    margin: 0 auto;
    padding: 32px 28px 80px 48px;
  }

  h1 {
    margin: 0 0 18px;
    font-size: 28px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 16px;
    margin-bottom: 28px;
    padding-bottom: 24px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .ef {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }

  .ef[data-type='rows'],
  .ef[data-type='longtext'],
  .ef[data-type='image'],
  .ef[data-type='tags'] {
    grid-column: 1 / -1;
  }

  .ef[data-type='boolean'] {
    flex-direction: row;
    align-items: center;
    gap: 8px;
  }

  .name {
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .name i {
    margin-left: 3px;
    color: var(--ui-orange);
    font-style: normal;
  }

  input:not([type='checkbox']),
  textarea,
  select {
    box-sizing: border-box;
    width: 100%;
    min-height: 28px;
    padding: 5px 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-md);
  }

  textarea {
    resize: vertical;
  }

  input:focus,
  textarea:focus,
  select:focus {
    outline: 0;
    border-color: var(--ui-accent);
  }

  input[type='checkbox'] {
    width: 16px;
    height: 16px;
    accent-color: var(--ui-accent);
  }

  .picture {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .pick {
    flex: none;
    height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .frame {
    width: 100%;
    height: 100%;
    border: 0;
    border-left: 1px solid var(--ui-divider);
    background: #fff;
  }

  .problem {
    margin: 12px 20px 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .failed {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    margin: 32px auto;
    width: min(760px, 100% - 56px);
    padding: 14px 16px;
    border-radius: var(--ui-radius-lg);
    background: color-mix(in srgb, var(--ui-orange) 12%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-md);
  }

  .failed p {
    margin: 0;
  }

  .failed button {
    height: 28px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .problem {
    padding: 8px 12px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }
</style>
