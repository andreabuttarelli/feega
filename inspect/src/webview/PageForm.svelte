<script lang="ts">
  import { onDestroy } from 'svelte';
  import ImageUp from '@lucide/svelte/icons/image-up';
  import ScanEye from '@lucide/svelte/icons/scan-eye';
  import LockIcon from '@lucide/svelte/icons/lock';
  import LockOpen from '@lucide/svelte/icons/lock-open';
  import { Hold } from '../messages';
  import type { AgentPresent, Present } from '../../../packages/share-protocol/src/frame';
  import Byline from './Byline.svelte';
  import TemplateInput from '../../../packages/cms-ui/src/TemplateInput.svelte';
  import { CLIENT_LOCK_NOTE, FormKind, Lock, Patch, Viewer, unlockPrompt, type FormItem, type FormSection, type Sibling } from './page-form';
  import { HISTORY_LABEL, agoOf, type Trail } from './page-trail';

  type Props = {
    title: string;
    lead?: string;
    sections: FormSection[];
    base: string;
    ready: boolean;
    uploads: boolean;
    onset: (item: FormItem, value: string) => void;
    onsrc: (item: FormItem, value: string) => void;
    onalt: (item: FormItem, value: string) => void;
    onupload: (item: FormItem, file: File) => void;
    trailOf?: (item: FormItem) => Trail | null;
    peers?: Present[];
    agents?: AgentPresent[];
    now?: number;
    ontyping?: (item: FormItem, value: string) => void;
    onpicture?: (item: FormItem, src: string) => void;
    onsibling?: (item: FormItem, sibling: Sibling, value: string) => void;
    onsee?: (item: FormItem) => void;
    viewer?: Viewer;
    onhold?: (item: FormItem, hold: Hold) => void;
    onagent?: (prompt: string) => void;
    oncopy?: (prompt: string) => void;
  };

  let { title, lead = 'Edit the text and pictures of this page. Changes save as a draft until you Publish.', sections, base, ready, uploads, onset, onsrc, onalt, onupload, trailOf = () => null, peers = [], agents = [], now = Date.now(), ontyping = () => undefined, onpicture = () => undefined, onsibling = () => undefined, onsee = () => undefined, viewer = Viewer.Developer, onhold = () => undefined, onagent = () => undefined, oncopy = () => undefined }: Props = $props();

  let unlocking = $state<Record<string, FormItem>>({});
  const toUnlock = $derived(Object.values(unlocking));
  const developer = $derived(viewer === Viewer.Developer);

  function choose(item: FormItem) {
    const { [item.key]: was, ...rest } = unlocking;
    unlocking = was ? rest : { ...rest, [item.key]: item };
  }

  function askUnlock() {
    onagent(unlockPrompt(toUnlock));
    unlocking = {};
  }

  function copyUnlock() {
    oncopy(unlockPrompt(toUnlock));
    unlocking = {};
  }

  let drafts = $state<Record<string, string>>({});
  let choosing = $state<string | null>(null);
  let dropping = $state<string | null>(null);
  let pickers = $state<Record<string, HTMLInputElement | null>>({});
  let picked = $state<Record<string, { from: string; src: string }>>({});
  const blobUrls = new Map<string, string>();

  function revokeBlob(key: string) {
    const url = blobUrls.get(key);
    if (url === undefined) {
      return;
    }

    URL.revokeObjectURL(url);
    blobUrls.delete(key);
  }

  function revokeAllBlobs() {
    for (const url of blobUrls.values()) {
      URL.revokeObjectURL(url);
    }

    blobUrls.clear();
  }

  onDestroy(revokeAllBlobs);

  $effect(() => {
    const values = new Map<string, string>();
    for (const section of sections) {
      for (const item of section.items) {
        values.set(item.key, item.value);
      }
    }

    for (const key of [...blobUrls.keys()]) {
      if (!values.has(key) || picked[key]?.from !== values.get(key)) {
        revokeBlob(key);
      }
    }
  });

  const pictureOf = (item: FormItem) => (picked[item.key]?.from === item.value ? picked[item.key].src : preview(item.value));
  const typing = (item: FormItem, value: string) => {
    drafts[item.key] = value;
    item.patch === Patch.Text && ontyping(item, value);
  };
  const showPicture = (item: FormItem, src: string) => {
    if (blobUrls.get(item.key) !== src) {
      revokeBlob(item.key);
    }

    picked[item.key] = { from: item.value, src };
    onpicture(item, src);
  };

  const shown = (item: FormItem) => drafts[item.key] ?? item.value;
  const finish = (item: FormItem, value: string) => {
    delete drafts[item.key];
    value !== item.value && onset(item, value);
  };
  const preview = (src: string) => (/^(https?:|data:|blob:)/.test(src) ? src : `${base}${src}`);

  function see(item: FormItem, e: MouseEvent & { currentTarget: HTMLButtonElement }) {
    const field = e.currentTarget.closest('.pf-field');
    onsee(item);
    field?.querySelector<HTMLElement>('input:not(.file):not(:disabled), textarea:not(:disabled), [data-action="replace"]')?.focus();
  }

  function chosen(item: FormItem, e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    file && upload(item, file);
  }

  function upload(item: FormItem, file: File) {
    const url = URL.createObjectURL(file);
    revokeBlob(item.key);
    blobUrls.set(item.key, url);
    showPicture(item, url);
    onupload(item, file);
  }

  function dropped(item: FormItem, e: DragEvent) {
    e.preventDefault();
    dropping = null;
    const file = e.dataTransfer?.files[0];
    file && upload(item, file);
  }

  function keyed(item: FormItem, e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur());
    e.key === 'Escape' && ((e.currentTarget.value = item.value), delete drafts[item.key], item.patch === Patch.Text && ontyping(item, item.value), e.currentTarget.blur());
  }
</script>

<div class="form" data-testid="page-form">
  <header>
    <h2>{title}</h2>
    <p>{lead}</p>
  </header>

  {#if toUnlock.length}
    <div class="unlock-bar" data-testid="unlock-bar">
      <button type="button" class="unlock-agent" data-testid="unlock-agent" onclick={askUnlock}>Ask your agent to unlock {toUnlock.length} {toUnlock.length === 1 ? 'field' : 'fields'}</button>
      <button type="button" class="unlock-copy" data-testid="unlock-copy" onclick={copyUnlock}>Copy prompt for your external agent</button>
    </div>
  {/if}
  {#each sections as section, at (at)}
    <section data-section={section.title}>
      <h3>{section.title}</h3>
      {#each section.items as item (item.key)}
        <div class="pf-field" class:locked={item.locked} data-field-at={item.at}>
          <div class="head">
            <label for={`pf-${item.key}`}>{item.label}</label>
            {#if item.locale}<span class="locale-tag" data-testid="field-locale">{item.locale}</span>{/if}
            <button type="button" class="see" data-action="see" title="See in the interface" aria-label={`See ${item.label} in the interface`} onclick={(e) => see(item, e)}><ScanEye size={12} /></button>
            {#if developer && item.lock === Lock.Code}
              <button type="button" class="lock" class:on={!!unlocking[item.key]} aria-pressed={!!unlocking[item.key]} data-testid="field-unlock" title="Let the client edit this. An agent moves it out of code" onclick={() => choose(item)}><LockIcon size={10} />Unlock</button>
            {:else if developer}
              <button type="button" class="lock" data-testid="field-hold" aria-pressed={item.lock === Lock.Held} title={item.lock === Lock.Held ? 'Locked for the client. Click to let them edit it' : 'The client can edit this. Click to lock it'} onclick={() => onhold(item, item.lock === Lock.Held ? Hold.Open : Hold.Held)}>{#if item.lock === Lock.Held}<LockIcon size={10} />{:else}<LockOpen size={10} />{/if}</button>
            {:else if item.locked}<span class="lock" title={CLIENT_LOCK_NOTE}><LockIcon size={10} />{CLIENT_LOCK_NOTE}</span>{/if}
          </div>
          {#if trailOf(item)}
            {@const trail = trailOf(item)!}
            <p class="trail" data-testid="field-trail" data-status={trail.status}><Byline name={trail.by} {peers} {agents} detail={`${agoOf(trail.time, now)}${trail.time ? ' · ' : ''}${HISTORY_LABEL[trail.status]}`} /></p>
          {/if}

          {#if item.kind === FormKind.Image}
            <div class="picture" class:over={dropping === item.key} role="group" aria-label={item.label} ondragover={(e) => uploads && !item.locked && (e.preventDefault(), (dropping = item.key))} ondragleave={() => (dropping = null)} ondrop={(e) => uploads && !item.locked && dropped(item, e)}>
              {#if item.value}<img src={pictureOf(item)} alt={item.alt ?? ''} />{:else}<div class="blank"></div>{/if}
              {#if !item.locked}
                <div class="actions">
                  <button type="button" data-action="replace" aria-expanded={choosing === item.key} onclick={() => (choosing = choosing === item.key ? null : item.key)}>Replace</button>
                  {#if uploads}
                    <input class="file" type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/svg+xml" bind:this={pickers[item.key]} data-testid="form-file" onchange={(e) => chosen(item, e)} />
                    <button type="button" data-action="upload" onclick={() => pickers[item.key]?.click()}><ImageUp size={12} />Upload</button>
                    <span class="hint">or drop a file here</span>
                  {/if}
                </div>
              {/if}
            </div>
            {#if choosing === item.key}
              <div class="choices" data-testid="form-choices">
                {#each item.choices ?? [] as choice (choice)}
                  <button type="button" class="choice" class:chosen={choice === item.value} data-choice={choice} title={choice} onclick={() => ((choosing = null), showPicture(item, preview(choice)), onsrc(item, choice))}><img src={preview(choice)} alt={choice} /></button>
                {:else}
                  <span class="hint">No pictures in the project yet. Upload one.</span>
                {/each}
              </div>
            {/if}
            {#if !item.locked && item.alt !== undefined}
              <input id={`pf-${item.key}`} class="input" type="text" placeholder="Describe the picture" value={item.alt} aria-label="Alt text" data-testid="form-alt" onchange={(e) => onalt(item, e.currentTarget.value)} />
            {/if}
          {:else if item.kind === FormKind.Video}
            <input id={`pf-${item.key}`} class="input" type="text" disabled={item.locked} value={shown(item)} placeholder="Paste a video address" oninput={(e) => (drafts[item.key] = e.currentTarget.value)} onblur={(e) => (delete drafts[item.key], e.currentTarget.value !== item.value && onsrc(item, e.currentTarget.value))} onkeydown={(e) => keyed(item, e)} />
          {:else if item.kind === FormKind.Template}
            <TemplateInput value={item.value} oncommit={(value) => onset(item, value)} />
          {:else if item.kind === FormKind.Long}
            <textarea id={`pf-${item.key}`} class="input" rows="4" disabled={item.locked} value={shown(item)} oninput={(e) => typing(item, e.currentTarget.value)} onblur={(e) => finish(item, e.currentTarget.value)}></textarea>
          {:else}
            <input id={`pf-${item.key}`} class="input" type="text" disabled={item.locked} value={shown(item)} oninput={(e) => typing(item, e.currentTarget.value)} onblur={(e) => finish(item, e.currentTarget.value)} onkeydown={(e) => keyed(item, e)} />
          {/if}
          {#if item.siblings?.length}
            <details class="siblings" data-testid="field-siblings">
              <summary>Other languages ({item.siblings.length})</summary>
              {#each item.siblings as sibling (sibling.locale)}
                <label class="sibling"><span class="locale-tag">{sibling.locale}</span><input class="input" type="text" value={sibling.value} data-testid="sibling-input" data-locale={sibling.locale} onchange={(e) => onsibling(item, sibling, e.currentTarget.value)} /></label>
              {/each}
            </details>
          {/if}
        </div>
      {/each}
    </section>
  {:else}
    <p class="empty" data-testid="form-empty">{ready ? 'Nothing on this page can be edited here yet.' : 'Reading the page…'}</p>
  {/each}
</div>

<style>
  .unlock-bar {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px;
    margin-bottom: 8px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider);
  }

  .unlock-agent {
    height: 30px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-accent);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .unlock-copy {
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 11px;
    opacity: 0.65;
    text-decoration: underline;
    cursor: pointer;
  }

  button.lock {
    border: 0;
    background: none;
    font: inherit;
    cursor: pointer;
  }

  button.lock.on {
    color: var(--ui-accent);
    opacity: 1;
  }

  .locale-tag {
    padding: 0 5px;
    border-radius: 9999px;
    background: color-mix(in srgb, currentColor 14%, transparent);
    font-size: 10px;
    text-transform: uppercase;
  }

  .siblings {
    margin-top: 6px;
    font-size: 12px;
  }

  .siblings summary {
    cursor: pointer;
    color: color-mix(in srgb, currentColor 60%, transparent);
  }

  .sibling {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 4px;
  }

  .sibling .input {
    flex: 1;
  }

  .trail {
    margin: 0 0 4px;
  }

  .form {
    display: grid;
    align-content: start;
    gap: 6px;
    max-width: 680px;
    margin: 0 auto;
    padding: 28px 32px 48px;
    box-sizing: border-box;
  }

  header {
    margin-bottom: 8px;
  }

  h2 {
    margin: 0 0 4px;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  header p {
    margin: 0;
    color: var(--ui-text-3);
  }

  section {
    display: grid;
    gap: 14px;
    padding: 18px 0 8px;
    border-top: 1px solid var(--ui-divider);
  }

  h3 {
    margin: 0;
    color: var(--ui-text-3);
    overflow: visible;
    font-size: var(--ui-text-sm);
    font-weight: 600;
    white-space: normal;
  }

  .pf-field {
    display: grid;
    gap: 6px;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  label {
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .see {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .see:hover,
  .see:focus-visible {
    color: var(--ui-accent);
  }

  .see:focus-visible {
    outline: 2px solid var(--ui-accent);
  }

  .lock {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .input {
    box-sizing: border-box;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-md);
    outline: 0;
  }

  textarea.input {
    resize: vertical;
    line-height: 1.45;
  }

  .input:focus {
    border-color: var(--ui-accent);
  }

  .input:disabled {
    background: none;
    border-style: dashed;
    color: var(--ui-text-2);
    cursor: not-allowed;
  }

  .picture {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px;
    border: 1px dashed var(--ui-divider);
    border-radius: var(--ui-radius-md, 8px);
  }

  .picture.over {
    border-color: var(--ui-accent);
    background: color-mix(in srgb, var(--ui-accent) 8%, transparent);
  }

  .picture img,
  .blank {
    flex: none;
    width: 112px;
    height: 72px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    object-fit: cover;
  }

  .actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .actions button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-divider);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .actions button:hover {
    background: var(--ui-input-hover);
  }

  .file {
    display: none;
  }

  .hint {
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 8px;
  }

  .choice {
    padding: 0;
    border: 2px solid transparent;
    border-radius: var(--ui-radius-sm);
    background: none;
    cursor: pointer;
    overflow: hidden;
  }

  .choice.chosen {
    border-color: var(--ui-accent);
  }

  .choice img {
    display: block;
    width: 100%;
    height: 56px;
    object-fit: cover;
  }

  .empty {
    margin: 20px 0;
    color: var(--ui-text-3);
  }
</style>
