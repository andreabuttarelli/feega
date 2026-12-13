<script lang="ts">
  import ImageUp from '@lucide/svelte/icons/image-up';
  import Lock from '@lucide/svelte/icons/lock';
  import Play from '@lucide/svelte/icons/play';
  import { developerOnly, Origin, SeoKey, type Changes, type Seo, type SeoField } from '@feega/site-text/seo/index';
  import { addressOf, Hint, hintOf, Network, NETWORKS, NETWORK_LABEL, networkCardOf, resultOf } from './seo-view';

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
  };

  let { seo, route, origin, base, developer, uploads, pending = {}, onsave, onupload }: Props = $props();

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
  const BADGE: Record<Origin, string> = {
    [Origin.Page]: '',
    [Origin.Inherited]: 'Inherited',
    [Origin.Absent]: '',
    [Origin.Locked]: 'Locked',
    [Origin.Translated]: 'Translated'
  };
  const NOINDEX_ON = 'true';

  let drafts = $state<Changes>({});
  let dropping = $state(false);
  let picker = $state<HTMLInputElement | null>(null);
  let network = $state(Network.Google);
  let shownPicture = $state<{ from: string; src: string } | null>(null);

  $effect(() => {
    seo;
    drafts = {};
  });

  const fieldOf = (key: SeoKey): SeoField | undefined => seo?.fields.find((field) => field.key === key);
  const valueOf = (key: SeoKey): string => drafts[key] ?? pending[key] ?? fieldOf(key)?.value ?? '';
  const locked = (key: SeoKey) => fieldOf(key)?.origin === Origin.Locked;
  const visible = (key: SeoKey) => developer || !developerOnly(key);
  const picture = $derived(shownPicture && shownPicture.from === valueOf(SeoKey.Image) ? shownPicture.src : addressOf(valueOf(SeoKey.Image), base));
  const result = $derived(resultOf(origin, route, valueOf(SeoKey.Title), valueOf(SeoKey.Description)));
  const card = $derived(network === Network.Google ? null : networkCardOf(network, { origin, base, title: valueOf(SeoKey.Title), description: valueOf(SeoKey.Description), image: picture, video: valueOf(SeoKey.Video) }));

  function finish(key: SeoKey, value: string) {
    delete drafts[key];
    value !== valueOf(key) && onsave({ [key]: value });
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
    e.key === 'Escape' && ((e.currentTarget.value = valueOf(key)), delete drafts[key], e.currentTarget.blur());
  }
</script>

{#snippet head(key: SeoKey)}
  {@const field = fieldOf(key)}
  <div class="head">
    <label for={`seo-${key}`}>{LABEL[key]}</label>
    {#if field && BADGE[field.origin]}<span class="badge" data-origin={field.origin} title={field.note}>{BADGE[field.origin]}</span>{/if}
    {#if locked(key)}<span class="lock" title={field?.note}><Lock size={10} />{field?.note}</span>{/if}
  </div>
{/snippet}

{#snippet counter(key: SeoKey)}
  {@const hint = hintOf(key, valueOf(key))}
  {#if hint.limit}<span class="count" data-state={hint.state} data-testid={`seo-count-${key}`}>{hint.count} / {hint.limit}{hint.state === Hint.Long ? '. Search engines will cut it' : ''}</span>{/if}
{/snippet}

<div class="seo" data-testid="seo-panel">
  {#if !seo}
    <p class="empty" data-testid="seo-empty">This page has no source file to read metadata from.</p>
  {:else}
    <div class="seo-field">
      {@render head(SeoKey.Title)}
      <input id="seo-title" class="input" type="text" disabled={locked(SeoKey.Title)} value={valueOf(SeoKey.Title)} data-testid="seo-title" oninput={(e) => (drafts[SeoKey.Title] = e.currentTarget.value)} onblur={(e) => finish(SeoKey.Title, e.currentTarget.value)} onkeydown={(e) => keyed(SeoKey.Title, e)} />
      {@render counter(SeoKey.Title)}
    </div>

    <div class="seo-field">
      {@render head(SeoKey.Description)}
      <textarea id="seo-description" class="input" rows="3" disabled={locked(SeoKey.Description)} value={valueOf(SeoKey.Description)} data-testid="seo-description" oninput={(e) => (drafts[SeoKey.Description] = e.currentTarget.value)} onblur={(e) => finish(SeoKey.Description, e.currentTarget.value)}></textarea>
      {@render counter(SeoKey.Description)}
    </div>

    <div class="seo-field">
      {@render head(SeoKey.OgTitle)}
      <input id="seo-og-title" class="input" type="text" placeholder={valueOf(SeoKey.Title)} disabled={locked(SeoKey.OgTitle)} value={valueOf(SeoKey.OgTitle)} data-testid="seo-og-title" oninput={(e) => (drafts[SeoKey.OgTitle] = e.currentTarget.value)} onblur={(e) => finish(SeoKey.OgTitle, e.currentTarget.value)} onkeydown={(e) => keyed(SeoKey.OgTitle, e)} />
    </div>

    <div class="seo-field">
      {@render head(SeoKey.OgDescription)}
      <textarea id="seo-og-description" class="input" rows="2" placeholder={valueOf(SeoKey.Description)} disabled={locked(SeoKey.OgDescription)} value={valueOf(SeoKey.OgDescription)} data-testid="seo-og-description" oninput={(e) => (drafts[SeoKey.OgDescription] = e.currentTarget.value)} onblur={(e) => finish(SeoKey.OgDescription, e.currentTarget.value)}></textarea>
    </div>

    <div class="seo-field">
      {@render head(SeoKey.Image)}
      <div class="picture" class:over={dropping} role="group" aria-label="Social image" ondragover={(e) => uploads && !locked(SeoKey.Image) && (e.preventDefault(), (dropping = true))} ondragleave={() => (dropping = false)} ondrop={(e) => uploads && !locked(SeoKey.Image) && dropped(e)}>
        {#if picture}<img src={picture} alt="" data-testid="seo-picture" />{:else}<div class="blank"></div>{/if}
        {#if !locked(SeoKey.Image) && uploads}
          <div class="actions">
            <input class="file" type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif" bind:this={picker} data-testid="seo-file" onchange={chosen} />
            <button type="button" data-action="upload" onclick={() => picker?.click()}><ImageUp size={12} />Upload</button>
            <span class="hint">or drop a file here</span>
          </div>
        {/if}
      </div>
      <input id="seo-image" class="input" type="text" placeholder="/og.png or a full address" disabled={locked(SeoKey.Image)} value={valueOf(SeoKey.Image)} data-testid="seo-image" oninput={(e) => (drafts[SeoKey.Image] = e.currentTarget.value)} onblur={(e) => finish(SeoKey.Image, e.currentTarget.value)} onkeydown={(e) => keyed(SeoKey.Image, e)} />
    </div>

    <div class="seo-field">
      {@render head(SeoKey.Video)}
      <input id="seo-video" class="input" type="text" placeholder="/intro.mp4 or a full address" disabled={locked(SeoKey.Video)} value={valueOf(SeoKey.Video)} data-testid="seo-video" oninput={(e) => (drafts[SeoKey.Video] = e.currentTarget.value)} onblur={(e) => finish(SeoKey.Video, e.currentTarget.value)} onkeydown={(e) => keyed(SeoKey.Video, e)} />
    </div>

    {#if visible(SeoKey.Canonical)}
      <div class="seo-field">
        {@render head(SeoKey.Canonical)}
        <input id="seo-canonical" class="input" type="text" placeholder="https://" disabled={locked(SeoKey.Canonical)} value={valueOf(SeoKey.Canonical)} data-testid="seo-canonical" oninput={(e) => (drafts[SeoKey.Canonical] = e.currentTarget.value)} onblur={(e) => finish(SeoKey.Canonical, e.currentTarget.value)} onkeydown={(e) => keyed(SeoKey.Canonical, e)} />
      </div>
    {/if}

    {#if visible(SeoKey.Noindex)}
      <label class="toggle" data-testid="seo-noindex-row">
        <input type="checkbox" disabled={locked(SeoKey.Noindex)} checked={valueOf(SeoKey.Noindex) === NOINDEX_ON} data-testid="seo-noindex" onchange={(e) => onsave({ [SeoKey.Noindex]: e.currentTarget.checked ? NOINDEX_ON : '' })} />
        <span>{LABEL[SeoKey.Noindex]}</span>
        {#if locked(SeoKey.Noindex)}<span class="lock"><Lock size={10} />{fieldOf(SeoKey.Noindex)?.note}</span>{/if}
      </label>
    {/if}

    <div class="previews">
      <div class="networks" role="tablist" aria-label="Preview as" data-testid="seo-networks">
        {#each NETWORKS as one (one)}
          <button type="button" role="tab" aria-selected={network === one} class:on={network === one} data-testid="seo-network" data-network={one} onclick={() => (network = one)}>{NETWORK_LABEL[one]}</button>
        {/each}
      </div>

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
    </div>
  {/if}
</div>

<style>
  .seo {
    display: grid;
    gap: 12px;
    padding: 4px 0;
    color: var(--ui-text);
  }

  .seo-field {
    display: grid;
    gap: 6px;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
  }

  label {
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
  }

  .badge {
    padding: 0 6px;
    border-radius: 9999px;
    background: color-mix(in srgb, currentColor 14%, transparent);
    color: var(--ui-text-2);
    font-size: 10px;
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

  .count {
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .count[data-state='long'] {
    color: var(--ui-orange);
  }

  .picture {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px;
    border: 1px dashed var(--ui-divider);
    border-radius: var(--ui-radius-md);
  }

  .picture.over {
    border-color: var(--ui-accent);
  }

  .picture img,
  .blank {
    flex: none;
    width: 96px;
    height: 50px;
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

  .file {
    display: none;
  }

  .hint {
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .toggle {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }

  .previews {
    display: grid;
    gap: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--ui-divider);
  }

  .networks {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .networks button {
    padding: 3px 8px;
    border: 0;
    border-radius: 9999px;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  .networks button.on {
    background: var(--ui-hover, rgba(127, 127, 127, 0.18));
    color: var(--ui-text);
  }

  .google {
    display: grid;
    gap: 2px;
    padding: 12px 14px;
    border-radius: var(--ui-radius-md);
    background: #fff;
    font-family: Arial, sans-serif;
  }

  .crumb {
    color: #202124;
    font-size: 12px;
  }

  .g-title {
    color: #1a0dab;
    font-size: 18px;
    line-height: 1.3;
  }

  .g-desc {
    color: #4d5156;
    font-size: 13px;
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

  .card[data-network='facebook'] .card-text {
    background: #f2f3f5;
    border-top: 1px solid #dadde1;
  }

  .card[data-network='messages'] {
    border: 0;
    border-radius: 14px;
    background: #e9f7e4;
  }

  .card[data-network='messages'] .card-text {
    background: #f0f2f5;
  }

  .card[data-network='slack'] {
    border: 0;
    border-left: 4px solid #dddddd;
    border-radius: 4px;
    padding: 2px 0 2px 10px;
    flex-direction: column-reverse;
  }

  .card[data-network='slack'] .media {
    max-width: 280px;
    margin: 6px 0;
    border-radius: 6px;
    overflow: hidden;
  }

  .card[data-network='slack'] .card-text {
    padding: 0;
  }

  .card[data-network='slack'] .c-title {
    color: #1264a3;
  }

  .empty {
    margin: 8px 0;
    color: var(--ui-text-3);
  }
</style>
