<script lang="ts">
  import { ToHost, type Pick } from '../messages';
  import { toHost } from './host';
  import { ImageSource, imageSource, readAsBase64 } from './image-file.svelte';
  import { sourceText } from './page-bridge';

  type Props = { pick: Pick; images: string[]; previews: Record<string, string> };

  let { pick, images, previews }: Props = $props();

  const REMOTE = /^(https?:|data:)/;
  const attr = (name: string) => pick.attributes?.find((a) => a.name === name)?.value ?? '';

  let fileInput = $state<HTMLInputElement | undefined>();
  let listing = $state(false);

  const at = $derived(sourceText(pick.source));
  const src = $derived(attr('src'));
  const thumbOf = (url: string) => previews[url] ?? (REMOTE.test(url) ? url : '');
  const write = (name: string, value: string) => toHost({ kind: ToHost.Attribute, at, name, value });

  function choose() {
    if (imageSource === ImageSource.Host) {
      toHost({ kind: ToHost.ImageReplace, at });
      return;
    }
    fileInput?.click();
  }

  async function uploaded(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (file) {
      toHost({ kind: ToHost.ImageReplace, at, name: file.name, data: await readAsBase64(file) });
    }
  }

  function fromProject() {
    listing = !listing;
    if (listing) {
      toHost({ kind: ToHost.ImagesList });
    }
  }
</script>

<div class="image" data-testid="phone-image">
  <div class="current">
    {#if thumbOf(src)}<img src={thumbOf(src)} alt="" />{:else}<span class="name">{src.split('/').pop() || 'no picture'}</span>{/if}
  </div>

  <button type="button" class="primary" data-testid="phone-photo-choose" onclick={choose}>choose a photo</button>
  <input bind:this={fileInput} type="file" accept="image/*" hidden onchange={uploaded} />
  <button type="button" class="plain" aria-expanded={listing} data-testid="phone-photo-project" onclick={fromProject}>from your project</button>

  {#if listing}
    <div class="grid" data-testid="phone-photo-list">
      {#each images as url (url)}
        <button type="button" class="tile" class:on={url === src} aria-label={url.split('/').pop()} onclick={() => write('src', url)}>
          {#if thumbOf(url)}<img src={thumbOf(url)} alt="" />{/if}
        </button>
      {:else}
        <p class="empty">no pictures in your project yet</p>
      {/each}
    </div>
  {/if}

  <label class="alt">
    <span>description</span>
    <small>read aloud to people who can't see it</small>
    <input type="text" value={attr('alt')} enterkeyhint="done" placeholder="what the picture shows" data-testid="phone-photo-alt" onchange={(e) => write('alt', e.currentTarget.value)} />
  </label>
</div>

<style>
  .image {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .current {
    display: grid;
    place-items: center;
    height: 140px;
    overflow: hidden;
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .current img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .primary,
  .plain {
    height: 48px;
    border: 0;
    border-radius: 24px;
    font: inherit;
    font-size: 16px;
    font-weight: 500;
  }

  .primary {
    background: var(--phone-pick);
    color: #fff;
  }

  .plain {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .tile {
    aspect-ratio: 1;
    padding: 0;
    overflow: hidden;
    border: 2px solid transparent;
    border-radius: 12px;
    background: var(--ui-input);
  }

  .tile.on {
    border-color: var(--phone-pick);
  }

  .tile img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .empty {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--ui-text-2);
  }

  .alt {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--ui-text-2);
  }

  .alt small {
    font-size: 14px;
  }

  .alt input {
    height: 48px;
    padding: 0 16px;
    border: 1px solid var(--ui-field-border);
    border-radius: 16px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 16px;
  }
</style>
