<script lang="ts">
  import DesignLogos from './DesignLogos.svelte';
  import { bring } from './design-bring.svelte';
  import type { DesignLink } from './design-link';
  import { figmaKeyOf } from './design-link';
  import { swipe } from './design-swipe.svelte';
  import { askPictures, checkVersion, reads } from './designs-read.svelte';
  import { SOURCE_LABEL } from './import-sources';

  type Props = { link: DesignLink };

  let { link }: Props = $props();

  const key = $derived(figmaKeyOf(link.url));
  const first = $derived(key ? reads.known[key]?.pages.find((page) => page.frames.length > 0)?.frames[0] : undefined);
  const picture = $derived(key && first ? (reads.pictures[`${key}|${first.id}`] ?? null) : null);

  $effect(() => {
    if (key) {
      checkVersion(key);
    }
  });

  $effect(() => {
    if (key && first) {
      askPictures(key, [first.id]);
    }
  });

  const compare = () => picture && (swipe.at = { link, picture, ids: first ? [first.id] : [] });
</script>

<div class="card" data-testid="design-link-card">
  {#if picture}<img class="pic" src={picture} alt={link.name} data-testid="design-link-picture" />{:else}<DesignLogos source={link.source} size={22} />{/if}
  <span class="name"><b>{link.name}</b><small>{SOURCE_LABEL[link.source]}</small></span>
  {#if picture}<button type="button" class="compare" data-testid="design-link-compare" onclick={compare}>compare</button>{/if}
  <button type="button" class="go" data-testid="design-link-bring" onclick={() => bring.link(link)}>bring it in</button>
</div>

<style>
  .card {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 8px 16px;
    padding: 10px 12px;
    border-radius: var(--ui-radius-md, 14px);
    background: var(--sh-card);
  }

  .pic {
    width: 56px;
    height: var(--sh-h40);
    border-radius: var(--ui-radius-sm, 10px);
    object-fit: cover;
    object-position: top;
  }

  .compare {
    padding: 8px 14px;
    border: 0;
    border-radius: 999px;
    background: #242424;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .name {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  b {
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  small {
    color: var(--ui-text-3);
  }

  .go {
    padding: 8px 14px;
    border: 0;
    border-radius: 999px;
    background: var(--sh-warm);
    color: #fff;
    font: inherit;
    cursor: pointer;
  }
</style>
