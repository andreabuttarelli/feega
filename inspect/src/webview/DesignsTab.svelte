<script lang="ts">
  import BringInRow from './BringInRow.svelte';
  import DesignFileView from './DesignFileView.svelte';
  import DesignLogos from './DesignLogos.svelte';
  import { bring } from './design-bring.svelte';
  import { figmaKeyOf } from './design-link';
  import { designs } from './designs-list.svelte';
  import { askFiles, checkVersion, openFile, reads } from './designs-read.svelte';
  import { ImportSource, SOURCE_LABEL } from './import-sources';

  let project = $state(reads.project);
  let opened = $state<string | null>(null);

  const when = (at: number) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  const pictureOf = (url: string) => {
    const key = figmaKeyOf(url);

    return reads.files?.find((file) => file.key === key)?.thumbnail ?? null;
  };

  const changed = (one: (typeof designs.list)[number]) => {
    const key = figmaKeyOf(one.url);

    return Boolean(key && one.inCode && one.version && reads.latest[key] && reads.latest[key] !== one.version);
  };

  const open = (one: (typeof designs.list)[number]) => {
    const key = figmaKeyOf(one.url);
    if (one.source === ImportSource.Figma && key) {
      opened = one.url;
      openFile(key);
      return;
    }
    bring.link(one);
  };

  const openProjectFile = (key: string, name: string) => {
    opened = `https://www.figma.com/design/${key}/${encodeURIComponent(name)}`;
    openFile(key);
  };

  $effect(() => {
    designs.list.forEach((one) => {
      const key = figmaKeyOf(one.url);
      if (key && one.inCode) {
        checkVersion(key);
      }
    });
  });

  $effect(() => {
    if (reads.project && reads.files === null) {
      askFiles(reads.project);
    }
  });
</script>

{#if opened}
  <DesignFileView url={opened} onback={() => (opened = null)} />
{:else}
  <div class="designs" data-testid="designs-tab">
    <h1>designs</h1>
    {#if designs.list.length > 0}
      <div class="grid">
        {#each designs.list as one (one.url)}
          <button type="button" class="card" data-testid="design-card" onclick={() => open(one)}>
            <span class="tile">
              {#if pictureOf(one.url)}<img src={pictureOf(one.url)} alt={one.name} />{:else}<DesignLogos source={one.source} size={34} />{/if}
            </span>
            <b>{one.name}</b>
            <small>{SOURCE_LABEL[one.source]} · {when(one.at)}</small>
            {#if changed(one)}
              <em class="changed" data-testid="design-changed">changed in Figma</em>
            {:else if one.inCode}
              <em data-testid="design-in-code">in your code</em>
            {/if}
          </button>
        {/each}
      </div>
    {:else}
      <p>The files you bring in show up here.</p>
    {/if}

    <h2>figma files</h2>
    <form class="project" onsubmit={(event) => (event.preventDefault(), askFiles(project))}>
      <input data-testid="design-project" placeholder="Figma project id" bind:value={project} />
      <button type="submit">show files</button>
    </form>
    {#if reads.error && !reads.detail}<p>Figma did not answer. Try again in a minute.</p>{/if}
    {#if reads.files && reads.files.length > 0}
      <div class="grid">
        {#each reads.files as file (file.key)}
          <button type="button" class="card" data-testid="design-file-card" onclick={() => openProjectFile(file.key, file.name)}>
            <span class="tile">{#if file.thumbnail}<img src={file.thumbnail} alt={file.name} />{:else}<DesignLogos source={ImportSource.Figma} size={34} />{/if}</span>
            <b>{file.name}</b>
          </button>
        {/each}
      </div>
    {/if}
    <BringInRow />
  </div>
{/if}

<style>
  .designs {
    padding: 40px;
    overflow: auto;
  }

  h1 {
    margin: 0 0 20px;
    font-size: var(--sh-t38);
    font-weight: 500;
    letter-spacing: -0.045em;
  }

  h2 {
    margin: 28px 0 10px;
    font-size: var(--sh-t15);
    font-weight: 500;
    color: var(--ui-text-3);
  }

  p {
    color: var(--ui-text-3);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
    gap: 14px;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px;
    border: 0;
    border-radius: var(--ui-radius-md, 14px);
    background: var(--sh-card);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .card:hover {
    background: #242424;
  }

  .tile {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 110px;
    margin-bottom: 8px;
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

  b {
    overflow: hidden;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  small {
    color: var(--ui-text-3);
  }

  em {
    color: var(--sh-warm);
    font-style: normal;
    font-size: var(--sh-t13);
  }

  .changed {
    color: #3d7bff;
  }

  .project {
    display: flex;
    gap: 8px;
    margin-bottom: 14px;
  }

  input {
    padding: 8px 12px;
    border: 0;
    border-radius: var(--ui-radius-sm, 10px);
    background: var(--sh-card);
    color: inherit;
    font: inherit;
  }

  button[type='submit'] {
    padding: 8px 16px;
    border: 0;
    border-radius: 999px;
    background: #242424;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
</style>
