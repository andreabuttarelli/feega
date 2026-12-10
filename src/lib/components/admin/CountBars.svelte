<script lang="ts">
  import './flow.css';

  type Row = { name: string; count: number };

  let { rows, title }: { rows: Row[]; title: string } = $props();

  const top = $derived(Math.max(1, ...rows.map((row) => row.count)));
</script>

<h3>{title}</h3>
{#if rows.length}
  <ul class="count-bars">
    {#each rows as row (row.name)}
      <li>
        <span class="name">{row.name}</span>
        <span class="track"><span class="fill" style="width: {(row.count / top) * 100}%"></span></span>
        <span class="count">{row.count}</span>
      </li>
    {/each}
  </ul>
{:else}
  <p class="note">None.</p>
{/if}

<style>
  .count-bars {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }

  .count-bars li {
    display: grid;
    grid-template-columns: minmax(80px, 140px) 1fr 36px;
    align-items: center;
    gap: 10px;
  }

  .track {
    height: 6px;
    border-radius: 999px;
    background: var(--sx-line);
    overflow: hidden;
  }

  .fill {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: var(--fx-blue);
  }

  .count {
    text-align: right;
  }
</style>
