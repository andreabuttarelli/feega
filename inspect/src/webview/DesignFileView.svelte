<script lang="ts">
  import { bring } from './design-bring.svelte';
  import { swipe } from './design-swipe.svelte';
  import { ImportSource } from './import-sources';
  import { askPictures, closeFile, reads } from './designs-read.svelte';

  type Props = { url: string; onback: () => void };

  let { url, onback }: Props = $props();

  let picked = $state<string[]>([]);

  const detail = $derived(reads.detail);
  const pictureOf = (id: string) => (detail ? reads.pictures[`${detail.key}|${id}`] : null);

  $effect(() => {
    if (detail) {
      askPictures(detail.key, detail.pages.flatMap((page) => page.frames.map((frame) => frame.id)));
    }
  });

  const toggle = (id: string) => {
    picked = picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id];
  };

  const compare = () => {
    const id = picked[0];
    const picture = id && detail ? reads.pictures[`${detail.key}|${id}`] : null;
    if (picture && detail) {
      swipe.at = { link: { source: ImportSource.Figma, url, name: detail.name }, picture, ids: picked };
    }
  };

  const bringIn = () => detail && bring.link({ source: ImportSource.Figma, url, name: detail.name }, picked);
</script>

<div class="file" data-testid="design-file">
  <button type="button" class="back" onclick={() => (closeFile(), onback())}>designs</button>
  {#if !detail}
    <p>{reads.error ? 'Figma did not answer. Try again in a minute.' : 'Opening the file'}</p>
  {:else}
    <h1>{detail.name}</h1>
    {#each detail.pages as page (page.id)}
      {#if page.frames.length > 0}
        <h2>{page.name}</h2>
        <div class="frames">
          {#each page.frames as frame (frame.id)}
            <button type="button" class="frame" class:on={picked.includes(frame.id)} data-testid="design-frame" aria-pressed={picked.includes(frame.id)} onclick={() => toggle(frame.id)}>
              <span class="pic">
                {#if pictureOf(frame.id)}<img src={pictureOf(frame.id)} alt={frame.name} />{/if}
              </span>
              <small>{frame.name}</small>
            </button>
          {/each}
        </div>
      {/if}
    {/each}
    {#if detail.components.length > 0}
      <h2>components</h2>
      <ul class="components" data-testid="design-components">
        {#each detail.components as one (one.id)}<li>{one.name}</li>{/each}
      </ul>
    {/if}
    <div class="bar">
      {#if picked.length > 0}<button type="button" class="compare" data-testid="design-compare" onclick={compare}>compare with your page</button>{/if}
      <button type="button" class="go" data-testid="design-bring" onclick={bringIn}>{picked.length > 0 ? `bring in ${picked.length}` : 'bring in all'}</button>
    </div>
  {/if}
</div>

<style>
  .file {
    padding: 40px;
    overflow: auto;
  }

  .back {
    margin-bottom: 16px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    cursor: pointer;
  }

  h1 {
    margin: 0 0 20px;
    font-size: var(--sh-t38);
    font-weight: 500;
    letter-spacing: -0.045em;
  }

  h2 {
    margin: 24px 0 10px;
    font-size: var(--sh-t15);
    font-weight: 500;
    color: var(--ui-text-3);
  }

  .frames {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 12px;
  }

  .frame {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border: 2px solid transparent;
    border-radius: var(--ui-radius-md, 14px);
    background: var(--sh-card);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .frame.on {
    border-color: var(--sh-warm);
  }

  .pic {
    display: block;
    height: 120px;
    border-radius: var(--ui-radius-sm, 10px);
    background: var(--sh-panel);
    overflow: hidden;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
  }

  small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ui-text-3);
  }

  .components {
    margin: 0;
    padding: 0;
    list-style: none;
    columns: 3 160px;
    color: var(--ui-text-3);
  }

  .bar {
    position: sticky;
    bottom: 0;
    display: flex;
    justify-content: flex-end;
    padding: 16px 0 0;
  }

  .compare {
    margin-right: 10px;
    padding: 10px 22px;
    border: 0;
    border-radius: 999px;
    background: #242424;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .go {
    padding: 10px 22px;
    border: 0;
    border-radius: 999px;
    background: var(--sh-warm);
    color: #fff;
    font: inherit;
    cursor: pointer;
  }
</style>
