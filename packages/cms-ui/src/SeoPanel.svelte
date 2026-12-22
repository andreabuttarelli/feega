<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ImageUp from '@lucide/svelte/icons/image-up';
  import Lock from '@lucide/svelte/icons/lock';
  import Play from '@lucide/svelte/icons/play';
  import { developerOnly, Origin, SeoKey, type Changes, type Seo, type SeoField } from '@feega/site-text/seo/index';
  import { addressOf, Hint, Section, FieldKind, hintOf, Network, NETWORKS, NETWORK_LABEL, networkCardOf, resultOf } from './seo-view';

  type Props = {
    seo: Seo | null;
    route: string;
    origin: string;
    base: string;
    developer: boolean;
    uploads: boolean;
    pending?: Changes;
    onsave: (changes: Changes) => void;
    onupload: (file: File) => void;
    onopen?: (at: { file: string; line: number; col: number }) => void;
  };

  let { seo, route, origin, base, developer, uploads, pending = {}, onsave, onupload, onopen }: Props = $props();

  const LABEL: Record<SeoKey, string> = {
    [SeoKey.Title]: 'Title',
    [SeoKey.Description]: 'Description',
    [SeoKey.OgTitle]: 'Share title',
    [SeoKey.OgDescription]: 'Share description',
    [SeoKey.Image]: 'Social image',
    [SeoKey.Video]: 'Social video',
    [SeoKey.Canonical]: 'Canonical address',
    [SeoKey.Noindex]: 'Hide from search engines'
  };
  const SECTION_LABEL: Record<Section, string> = {
    [Section.Preview]: 'Preview',
    [Section.Search]: 'Search',
    [Section.Social]: 'Social',
    [Section.Advanced]: 'Advanced'
  };
  const SECTIONS = Object.values(Section);
  const BADGE: Record<Origin, string> = {
    [Origin.Page]: '',
    [Origin.Inherited]: 'Inherited',
    [Origin.Absent]: '',
    [Origin.Locked]: '',
    [Origin.Traced]: 'In code',
    [Origin.Translated]: 'Translated'
  };
  const SAME_AS: Partial<Record<SeoKey, { source: SeoKey; words: string }>> = {
    [SeoKey.OgTitle]: { source: SeoKey.Title, words: 'Same as title' },
    [SeoKey.OgDescription]: { source: SeoKey.Description, words: 'Same as description' }
  };
  const NOINDEX_ON = 'true';
  const LOCK_TIP = 'Set by the developer, edit it in code';
  const NOT_SET = 'Not set';
  const FIRST_COLUMN = 1;
  const FIRST_LINE = 1;

  let drafts = $state<Changes>({});
  let dropping = $state(false);
  let picker = $state<HTMLInputElement | null>(null);
  let network = $state(Network.Google);
  let shownPicture = $state<{ from: string; src: string } | null>(null);
  let shut = $state<Record<Section, boolean>>({ [Section.Preview]: false, [Section.Search]: false, [Section.Social]: false, [Section.Advanced]: true });

  let sent = $state<Changes>({});

  $effect(() => {
    route;
    untrack(() => {
      drafts = {};
      sent = {};
    });
  });

  $effect(() => {
    seo;
    untrack(() => {
      for (const key of Object.keys(sent) as SeoKey[]) {
        fieldOf(key)?.value === sent[key] && delete sent[key];
      }
    });
  });

  const fieldOf = (key: SeoKey): SeoField | undefined => seo?.fields.find((field) => field.key === key);
  const valueOf = (key: SeoKey): string => drafts[key] ?? sent[key] ?? pending[key] ?? fieldOf(key)?.value ?? '';
  const locked = (key: SeoKey) => fieldOf(key)?.origin === Origin.Locked;
  const visible = (key: SeoKey) => developer || !developerOnly(key);
  const shownOf = (key: SeoKey): string => {
    const same = SAME_AS[key];
    return same && drafts[key] === undefined && valueOf(key) === valueOf(same.source) ? '' : valueOf(key);
  };
  const emptyWords = (key: SeoKey) => SAME_AS[key]?.words ?? NOT_SET;
  const placeholderOf = (key: SeoKey, fallback: string) => SAME_AS[key]?.words ?? fallback;
  const picture = $derived(shownPicture && shownPicture.from === valueOf(SeoKey.Image) ? shownPicture.src : addressOf(valueOf(SeoKey.Image), base));
  const cardTitle = $derived(valueOf(SeoKey.OgTitle) || valueOf(SeoKey.Title));
  const cardDescription = $derived(valueOf(SeoKey.OgDescription) || valueOf(SeoKey.Description));
  const result = $derived(resultOf(origin, route, valueOf(SeoKey.Title), valueOf(SeoKey.Description)));
  const card = $derived(network === Network.Google ? null : networkCardOf(network, { origin, base, title: cardTitle, description: cardDescription, image: picture, video: valueOf(SeoKey.Video) }));

  function finish(key: SeoKey, value: string) {
    delete drafts[key];
    if (value !== shownOf(key)) {
      sent[key] = value;
      onsave({ [key]: value });
    }
  }

  function chosen(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    file && upload(file);
  }

  function upload(file: File) {
    shownPicture = { from: valueOf(SeoKey.Image), src: URL.createObjectURL(file) };
    onupload(file);
  }

  function dropped(e: DragEvent) {
    e.preventDefault();
    dropping = false;
    const file = e.dataTransfer?.files[0];
    file && upload(file);
  }

  function keyed(key: SeoKey, e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur());
    e.key === 'Escape' && ((e.currentTarget.value = shownOf(key)), delete drafts[key], e.currentTarget.blur());
  }
</script>

{#snippet head(key: SeoKey)}
  {@const field = fieldOf(key)}
  {@const hint = hintOf(key, valueOf(key))}
  <div class="head">
    <label for={`seo-${key}`}>{LABEL[key]}</label>
    {#if field && BADGE[field.origin]}<span class="badge" data-origin={field.origin} title={field.note}>{BADGE[field.origin]}</span>{/if}
    {#if locked(key)}<span class="lock" title={LOCK_TIP} role="img" aria-label={LOCK_TIP} data-testid={`seo-lock-${key}`}><Lock size={11} /></span>{/if}
    {#if hint.limit}<span class="count" data-state={hint.state} data-testid={`seo-count-${key}`} title={hint.state === Hint.Long ? 'Search engines will cut it' : undefined}>{hint.count}/{hint.limit}</span>{/if}
  </div>
{/snippet}

{#snippet where(key: SeoKey)}
  {@const field = fieldOf(key)}
  {#if field?.file && onopen}
    <button type="button" class="where" title="Open in the editor" data-testid={`seo-where-${key}`} onclick={() => onopen({ file: field.file!, line: field.line ?? FIRST_LINE, col: FIRST_COLUMN })}>{field.file.split('/').pop()}{field.line ? `:${field.line}` : ''}</button>
  {/if}
{/snippet}

{#snippet text(key: SeoKey, id: string, kind: FieldKind, placeholder: string)}
  <div class="seo-field">
    {@render head(key)}
    {#if locked(key)}
      <p class="plain" class:muted={!shownOf(key)} data-testid={`seo-${id}`}>{shownOf(key) || emptyWords(key)}</p>
      {@render where(key)}
    {:else if kind === FieldKind.Area}
      <textarea id={`seo-${key}`} class="input area" rows="1" placeholder={placeholderOf(key, placeholder)} value={shownOf(key)} data-testid={`seo-${id}`} oninput={(e) => (drafts[key] = e.currentTarget.value)} onblur={(e) => finish(key, e.currentTarget.value)}></textarea>
    {:else}
      <input id={`seo-${key}`} class="input" type="text" placeholder={placeholderOf(key, placeholder)} value={shownOf(key)} data-testid={`seo-${id}`} oninput={(e) => (drafts[key] = e.currentTarget.value)} onblur={(e) => finish(key, e.currentTarget.value)} onkeydown={(e) => keyed(key, e)} />
    {/if}
  </div>
{/snippet}

{#snippet section(id: Section, body: Snippet)}
  <section class="section" data-testid={`seo-section-${id}`}>
    <button type="button" class="section-head" aria-expanded={!shut[id]} data-testid={`seo-toggle-${id}`} onclick={() => (shut[id] = !shut[id])}>
      <span class="chevron" class:shut={shut[id]}><ChevronDown size={12} /></span>{SECTION_LABEL[id]}
    </button>
    {#if !shut[id]}<div class="body">{@render body()}</div>{/if}
  </section>
{/snippet}

{#snippet previews()}
  {#if !card}
    <div class="google" data-testid="seo-google">
      <span class="crumb">{result.crumb}</span>
      <span class="g-title">{result.title}</span>
      <span class="g-desc">{result.description || 'No description. Search engines will pick text from the page.'}</span>
    </div>
  {:else}
    <div class="card" data-network={network} data-testid="seo-card">
      <div class="media" style={`aspect-ratio: ${card.ratio} / 1`}>
        {#if card.image}<img src={card.image} alt="" />{:else}<div class="card-blank">{card.video ? '' : 'No image'}</div>{/if}
        {#if card.video}<span class="play" data-testid="seo-video-badge"><Play size={18} fill="currentColor" /></span>{/if}
      </div>
      <div class="card-text">
        <span class="c-host">{card.host}</span>
        <span class="c-title">{card.title}</span>
        {#if card.description}<span class="c-desc">{card.description}</span>{/if}
      </div>
    </div>
  {/if}

  <div class="networks" role="tablist" aria-label="Preview as" data-testid="seo-networks">
    {#each NETWORKS as one (one)}
      <button type="button" role="tab" class="seg" aria-selected={network === one} data-state={network === one ? 'active' : 'inactive'} data-testid="seo-network" data-network={one} onclick={() => (network = one)}>{NETWORK_LABEL[one]}</button>
    {/each}
  </div>
{/snippet}

{#snippet searching()}
  {@render text(SeoKey.Title, 'title', FieldKind.Line, '')}
  {@render text(SeoKey.Description, 'description', FieldKind.Area, '')}
{/snippet}

{#snippet social()}
  {@render text(SeoKey.OgTitle, 'og-title', FieldKind.Line, '')}
  {@render text(SeoKey.OgDescription, 'og-description', FieldKind.Area, '')}

  <div class="seo-field">
    {@render head(SeoKey.Image)}
    <div class="picture" class:over={dropping} role="group" aria-label="Social image" ondragover={(e) => uploads && !locked(SeoKey.Image) && (e.preventDefault(), (dropping = true))} ondragleave={() => (dropping = false)} ondrop={(e) => uploads && !locked(SeoKey.Image) && dropped(e)}>
      {#if picture}<img class="thumb" src={picture} alt="" data-testid="seo-picture" />{:else}<div class="thumb"></div>{/if}
      {#if locked(SeoKey.Image)}
        <p class="plain" class:muted={!valueOf(SeoKey.Image)} data-testid="seo-image">{valueOf(SeoKey.Image) || NOT_SET}</p>
        {@render where(SeoKey.Image)}
      {:else}
        <input id="seo-image" class="input" type="text" placeholder="/og.png or a full address" value={valueOf(SeoKey.Image)} data-testid="seo-image" oninput={(e) => (drafts[SeoKey.Image] = e.currentTarget.value)} onblur={(e) => finish(SeoKey.Image, e.currentTarget.value)} onkeydown={(e) => keyed(SeoKey.Image, e)} />
        {#if uploads}
          <input class="file" type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif" bind:this={picker} data-testid="seo-file" onchange={chosen} />
          <button type="button" class="upload" data-action="upload" title="Upload an image, or drop one here" onclick={() => picker?.click()}><ImageUp size={12} />Upload</button>
        {/if}
      {/if}
    </div>
  </div>
{/snippet}

{#snippet advanced()}
  {#if visible(SeoKey.Canonical)}{@render text(SeoKey.Canonical, 'canonical', FieldKind.Line, 'https://')}{/if}
  {@render text(SeoKey.Video, 'video', FieldKind.Line, '/intro.mp4 or a full address')}

  {#if visible(SeoKey.Noindex)}
    <div class="toggle" data-testid="seo-noindex-row">
      <label for="seo-noindex">{LABEL[SeoKey.Noindex]}</label>
      {#if locked(SeoKey.Noindex)}
        <span class="lock" title={LOCK_TIP} role="img" aria-label={LOCK_TIP}><Lock size={11} /></span>
        <span class="plain end" data-testid="seo-noindex">{valueOf(SeoKey.Noindex) === NOINDEX_ON ? 'On' : 'Off'}</span>
      {:else}
        <input id="seo-noindex" class="switch" type="checkbox" role="switch" checked={valueOf(SeoKey.Noindex) === NOINDEX_ON} data-testid="seo-noindex" onchange={(e) => onsave({ [SeoKey.Noindex]: e.currentTarget.checked ? NOINDEX_ON : '' })} />
      {/if}
    </div>
  {/if}
{/snippet}

<div class="seo" data-testid="seo-panel">
  {#if !seo}
    <p class="empty" data-testid="seo-empty">This page has no source file to read metadata from.</p>
  {:else}
    {@render section(Section.Preview, previews)}
    {@render section(Section.Search, searching)}
    {@render section(Section.Social, social)}
    {@render section(Section.Advanced, advanced)}
  {/if}
</div>

<style>
  .seo {
    display: grid;
    gap: 16px;
    color: var(--ui-text);
  }

  .section {
    display: grid;
    gap: 4px;
  }

  .section-head {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 32px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }

  .chevron {
    display: grid;
    place-items: center;
    width: 16px;
    color: var(--ui-text-3);
    transition: transform 120ms ease;
  }

  .chevron.shut {
    transform: rotate(-90deg);
  }

  .body {
    display: grid;
    gap: 12px;
  }

  .seo-field {
    display: grid;
    gap: 6px;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 16px;
  }

  label {
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .badge {
    padding: 0 6px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: 10px;
  }

  .lock {
    display: inline-flex;
    color: var(--ui-text-3);
    cursor: help;
  }

  .count {
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-variant-numeric: tabular-nums;
  }

  .count[data-state='long'] {
    color: var(--ui-orange);
  }

  .input {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-md);
    box-shadow: none;
    outline: 0;
  }

  .input:hover {
    border-color: var(--ui-field-border-hover);
  }

  .input:focus {
    border-color: var(--ui-accent);
  }

  .input::placeholder {
    color: var(--ui-text-3);
  }

  .area {
    height: auto;
    min-height: 28px;
    padding: 5px 8px;
    field-sizing: content;
    line-height: 1.4;
    resize: none;
  }

  .where {
    justify-self: start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-decoration: underline;
    cursor: pointer;
  }

  .where:hover {
    color: var(--ui-text);
  }

  .plain {
    margin: 0;
    color: var(--ui-text);
    font-size: var(--ui-text-md);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .plain.muted {
    color: var(--ui-text-3);
  }

  .plain.end {
    margin-left: auto;
  }

  .picture {
    display: flex;
    align-items: center;
    gap: 8px;
    border-radius: var(--ui-radius-sm);
    outline: 1px dashed transparent;
    outline-offset: 4px;
  }

  .picture.over {
    outline-color: var(--ui-accent);
  }

  .thumb {
    flex: none;
    box-sizing: border-box;
    width: 28px;
    height: 28px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    object-fit: cover;
  }

  .upload {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .upload:hover {
    background: var(--ui-input-hover);
  }

  .file {
    display: none;
  }

  .toggle {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 28px;
  }

  .switch {
    appearance: none;
    position: relative;
    flex: none;
    width: 28px;
    height: 16px;
    margin: 0 0 0 auto;
    border-radius: var(--ui-radius-full);
    background: var(--ui-field-border-hover);
    cursor: pointer;
    transition: background 120ms ease;
  }

  .switch::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: var(--ui-radius-full);
    background: #fff;
    transition: transform 120ms ease;
  }

  .switch:checked {
    background: var(--ui-accent-solid, var(--ui-accent));
  }

  .switch:checked::after {
    transform: translateX(12px);
  }

  .networks {
    display: flex;
    align-items: center;
    gap: 2px;
    box-sizing: border-box;
    height: 28px;
    padding: 2px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
  }

  .seg {
    display: inline-flex;
    flex: 1 1 0;
    align-items: center;
    justify-content: center;
    height: 24px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .seg[data-state='active'] {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow:
      0 1px 3px rgb(0 0 0 / 0.18),
      0 0 0 0.5px rgb(0 0 0 / 0.06);
  }

  .google {
    display: grid;
    gap: 2px;
    padding: 12px 14px;
    border-radius: var(--ui-radius-md);
    overflow-wrap: anywhere;
    background: #fff;
    font-family: Arial, sans-serif;
  }

  .crumb {
    color: #202124;
    font-size: 11px;
  }

  .g-title {
    color: #1a0dab;
    font-size: 16px;
    line-height: 1.3;
  }

  .g-desc {
    color: #4d5156;
    font-size: 12px;
    line-height: 1.5;
  }

  .card {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid #dadde1;
    background: #fff;
    font-family: Arial, sans-serif;
  }

  .media {
    position: relative;
    width: 100%;
  }

  .media img,
  .card-blank {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    background: #e9ebee;
  }

  .card-blank {
    display: grid;
    place-items: center;
    color: #8a8d91;
    font-size: 12px;
  }

  .play {
    position: absolute;
    inset: 0;
    margin: auto;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 9999px;
    background: rgba(0, 0, 0, 0.62);
    color: #fff;
  }

  .card-text {
    display: grid;
    gap: 2px;
    padding: 10px 12px;
  }

  .c-host {
    color: #606770;
    font-size: 11px;
  }

  .c-title {
    color: #1d2129;
    font-size: 15px;
    font-weight: 600;
  }

  .c-desc {
    color: #606770;
    font-size: 13px;
  }

  .card[data-network='x'] {
    border-radius: 16px;
  }

  .card[data-network='x'] .card-text {
    order: 1;
  }

  .card[data-network='x'] .c-host {
    order: 3;
  }

  .card[data-network='x'] .c-title {
    order: 1;
    font-weight: 400;
    font-size: 14px;
  }

  .card[data-network='x'] .c-desc {
    order: 2;
    font-size: 13px;
  }

  .card[data-network='linkedin'] {
    border-radius: 2px;
  }

  .card[data-network='linkedin'] .card-text {
    background: #edf3f8;
  }

  .card[data-network='linkedin'] .c-host {
    order: 2;
  }

  .card[data-network='messages'] {
    border: 0;
    border-radius: 14px;
    background: #e9f7e4;
  }

  .card[data-network='messages'] .card-text {
    background: #f0f2f5;
  }

  .empty {
    margin: 8px 0;
    color: var(--ui-text-3);
  }
</style>
