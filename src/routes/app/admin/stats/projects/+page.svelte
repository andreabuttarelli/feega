<script lang="ts">
  import Failed from '$lib/components/admin/Failed.svelte';
  import Tile from '$lib/components/admin/Tile.svelte';
  import type { Count } from '$lib/server/admin/stats-projects';

  let { data } = $props();

  const projects = $derived(data.projects);

  const stack = $derived(
    projects
      ? ([
          ['Frameworks', projects.frameworks],
          ['Framework major versions', projects.frameworkVersions],
          ['Package managers', projects.packageManagers],
          ['Public or private', projects.visibility],
          ['Remote hosts', projects.hosts],
          ['Project size, files', projects.sizes],
          ['Monorepo', projects.monorepo],
          ['TypeScript', projects.typescript],
          ['Distinct projects per install', projects.projectsPerInstall]
        ] as [string, Count[]][])
      : []
  );

  const devices = $derived(
    projects
      ? ([
          ['Operating systems', projects.devices.os],
          ['Editors', projects.devices.editors],
          ['Browsers', projects.devices.browsers],
          ['Form factor', projects.devices.formFactors],
          ['Viewport width', projects.devices.viewports],
          ['Node major', projects.devices.nodeMajors],
          ['CPU count', projects.devices.cpus],
          ['Memory, GB', projects.devices.rams],
          ['VS Code version', projects.devices.hostVersions]
        ] as [string, Count[]][])
      : []
  );
</script>

{#snippet counts(title: string, rows: Count[])}
  <h2>{title}</h2>
  {#if rows.length}
    <div class="scroll"><table>
      <thead><tr><th>Value</th><th>Installs</th></tr></thead>
      <tbody>
        {#each rows as row (row.value)}
          <tr><td>{row.value}</td><td>{row.installs}</td></tr>
        {/each}
      </tbody>
    </table></div>
  {:else}
    <p class="empty">No data yet.</p>
  {/if}
{/snippet}

{#if projects}
  <div class="tiles">
    <Tile value={projects.distinct.installs} label="Installs" />
    <Tile value={projects.distinct.devices} label="Devices" />
  </div>

  {#if projects.empty}
    <p class="empty">No project data yet. It appears once installs send project details.</p>
  {:else}
    {#each stack as [title, rows] (title)}
      {@render counts(title, rows)}
    {/each}

    <h2>Public repos using Feega</h2>
    {#if projects.publicRepos.length}
      <div class="scroll"><table>
        <thead><tr><th>Repo</th><th>First seen</th><th>Last seen</th><th>Installs</th></tr></thead>
        <tbody>
          {#each projects.publicRepos as repo (repo.name)}
            <tr><td>{repo.name}</td><td>{repo.first}</td><td>{repo.last}</td><td>{repo.installs}</td></tr>
          {/each}
        </tbody>
      </table></div>
    {:else}
      <p class="empty">No public repos yet.</p>
    {/if}
  {/if}

  <h2>Devices</h2>
  {#each devices as [title, rows] (title)}
    {@render counts(title, rows)}
  {/each}
{:else}
  <Failed />
{/if}
