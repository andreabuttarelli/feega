<script lang="ts">
  type Row = { name: string; visitors: number; pageviews: number };

  let { title, rows, head }: { title: string; rows: Row[] | null; head: string } = $props();
</script>

<h3>{title}</h3>
{#if rows?.length}
  <div class="scroll"><table>
    <thead><tr><th>{head}</th><th>Visitors</th><th>Pageviews</th></tr></thead>
    <tbody>
      {#each rows as row (row.name)}
        <tr><td>{row.name}</td><td>{row.visitors}</td><td>{row.pageviews}</td></tr>
      {/each}
    </tbody>
  </table></div>
{:else}
  <p class="empty">{rows ? 'No traffic in this range.' : "Couldn't read Vercel Analytics."}</p>
{/if}
