<script lang="ts">
  import BringInRow from './BringInRow.svelte';
  import DesignLogos from './DesignLogos.svelte';
  import { bring } from './design-bring.svelte';
  import { designs } from './designs-list.svelte';
  import { SOURCE_LABEL } from './import-sources';

  const when = (at: number) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
</script>

<div class="designs" data-testid="designs-tab">
  <h1>designs</h1>
  {#if designs.list.length === 0}
    <p>The files you bring in show up here.</p>
    <BringInRow />
  {:else}
    <div class="grid">
      {#each designs.list as one (one.url)}
        <button type="button" class="card" data-testid="design-card" onclick={() => bring.link(one)}>
          <span class="tile"><DesignLogos source={one.source} size={34} /></span>
          <b>{one.name}</b>
          <small>{SOURCE_LABEL[one.source]} · {when(one.at)}</small>
          {#if one.inCode}<em>in your code</em>{/if}
        </button>
      {/each}
    </div>
    <BringInRow />
  {/if}
</div>

<style>
  .designs {
    padding: 40px;
    overflow: auto;
  }

  h1 {
    margin: 0 0 20px;
    font-size: 38px;
    font-weight: 500;
    letter-spacing: -0.045em;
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
    background: #1c1c1c;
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
    background: #141414;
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
    color: #ff5100;
    font-style: normal;
    font-size: 13px;
  }
</style>
