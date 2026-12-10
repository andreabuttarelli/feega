<script lang="ts">
  import Failed from '$lib/components/admin/Failed.svelte';
  let { data } = $props();

  const EDIT_DIM_TITLES = [
    ['prop_category', 'Property category'],
    ['target', 'Edit target'],
    ['file_ext', 'File type'],
    ['breakpoint', 'Breakpoint'],
    ['state', 'State']
  ] as const;
</script>

<h2>By surface, last 30 days</h2>
{#if data.bySurface}
<div class="scroll"><table>
  <thead><tr><th>Surface</th><th>Installs</th><th>Active, last 7 days</th></tr></thead>
  <tbody>
    {#each data.bySurface as row (row.surface)}
      <tr><td>{row.surface}</td><td>{row.installs}</td><td>{row.active_7d}</td></tr>
    {/each}
  </tbody>
</table></div>
<p class="note">Desktop app events before 30/11/2026 count as npx feega.</p>
{:else}
<Failed />
{/if}

<h2>Weekly active installs by editor</h2>
{#if data.weekly}
<div class="scroll"><table>
  <thead><tr><th>Week</th><th>Editor</th><th>Installs</th></tr></thead>
  <tbody>
    {#each data.weekly as row (`${row.week}-${row.editor}`)}
      <tr><td>{row.week}</td><td>{row.editor}</td><td>{row.installs}</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}

<h2>Surface, last 30 days</h2>
{#if data.surfaces}
<div class="scroll"><table>
  <thead><tr><th>Host</th><th>OS</th><th>Version</th><th>Installs</th></tr></thead>
  <tbody>
    {#each data.surfaces as row (`${row.editor}-${row.os}-${row.ext_version}`)}
      <tr><td>{row.editor}</td><td>{row.os}</td><td>{row.ext_version}</td><td>{row.installs}</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}

<h2>Onboarding by step</h2>
{#if data.onboarding}
<div class="scroll"><table>
  <thead><tr><th>Step</th><th>Viewed</th><th>Completed</th><th>Skipped</th></tr></thead>
  <tbody>
    {#each data.onboarding as row (row.step)}
      <tr><td>{row.step}</td><td>{row.viewed}</td><td>{row.completed}</td><td>{row.skipped}</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}

<h2>Diffs per day, last 30 days</h2>
{#if data.diffs}
<div class="scroll"><table>
  <thead><tr><th>Day</th><th>Diffs</th><th>AI</th><th>Reverted</th><th>Lines +</th><th>Lines -</th></tr></thead>
  <tbody>
    {#each data.diffs as row (row.day)}
      <tr><td>{row.day}</td><td>{row.diffs}</td><td>{row.aiShare}%</td><td>{row.revertRate}%</td><td>{row.lines_added}</td><td>{row.lines_removed}</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}

{#if data.editDims}
  {#each EDIT_DIM_TITLES as [dim, title] (dim)}
    <h2>{title}, last 30 days</h2>
    <div class="scroll"><table>
      <thead><tr><th>Value</th><th>Diffs</th></tr></thead>
      <tbody>
        {#each data.editDims[dim] as row (row.value)}
          <tr><td>{row.value}</td><td>{row.diffs}</td></tr>
        {/each}
      </tbody>
    </table></div>
  {/each}
{:else}
<h2>Edit breakdown</h2>
<Failed />
{/if}

<h2>Feature usage, last 30 days</h2>
{#if data.features}
<div class="scroll"><table>
  <thead><tr><th>Event</th><th>Count</th><th>Installs</th></tr></thead>
  <tbody>
    {#each data.features as row (row.event)}
      <tr><td>{row.event}</td><td>{row.events}</td><td>{row.installs}</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}

<h2>AI agents, last 30 days</h2>
{#if data.agents}
<div class="scroll"><table>
  <thead><tr><th>Agent</th><th>Sessions</th><th>Messages</th><th>Tool calls</th><th>Allowed</th><th>Rejected</th><th>Cancels</th><th>Errors</th><th>Diffs</th><th>Reverted</th></tr></thead>
  <tbody>
    {#each data.agents as row (row.agent)}
      <tr><td>{row.agent}</td><td>{row.sessions}</td><td>{row.messages}</td><td>{row.tool_calls}</td><td>{row.allowed}</td><td>{row.rejected}</td><td>{row.cancels}</td><td>{row.errors}</td><td>{row.diffs}</td><td>{row.reverted}</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}

<h2>Errors, last 30 days</h2>
{#if data.errors}
<div class="scroll"><table>
  <thead><tr><th>Event</th><th>Class</th><th>Area</th><th>Count</th><th>Installs</th></tr></thead>
  <tbody>
    {#each data.errors as row (`${row.event}-${row.error_class}-${row.area}`)}
      <tr><td>{row.event}</td><td>{row.error_class}</td><td>{row.area}</td><td>{row.events}</td><td>{row.installs}</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}

<h2>Frameworks and styling, last 30 days</h2>
{#if data.frameworks}
<div class="scroll"><table>
  <thead><tr><th>Framework</th><th>Styling</th><th>Installs</th></tr></thead>
  <tbody>
    {#each data.frameworks as row (`${row.framework}-${row.styling}`)}
      <tr><td>{row.framework}</td><td>{row.styling}</td><td>{row.installs}</td></tr>
    {/each}
  </tbody>
</table></div>
{:else}
<Failed />
{/if}
