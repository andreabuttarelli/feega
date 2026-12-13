<script lang="ts">
  import { enhance } from '$app/forms';
  import { variablesOf } from '$lib/crm/email-templates';
  import TemplateEditor from '../TemplateEditor.svelte';
  import Unavailable from '../Unavailable.svelte';

  let { data, form } = $props();

  const SAMPLE = { name: 'Alex', format: 'video', channel: 'YouTube' };
  let chosen = $state('');

  const variables = $derived.by(() => {
    const row = data.unavailable ? undefined : data.influencers.find((entry) => entry.id === chosen);

    return row ? variablesOf(row) : SAMPLE;
  });
</script>

{#if data.unavailable}
  <Unavailable />
{:else}
  <div class="template-bar">
    <label class="filter">
      <span class="filter-label">Preview with</span>
      <select bind:value={chosen} data-testid="crm-preview-influencer">
        <option value="">Sample (Alex, video, YouTube)</option>
        {#each data.influencers as row (row.id)}<option value={row.id}>{row.name}</option>{/each}
      </select>
    </label>
    {#if data.templates.length === 0}
      <form method="post" action="?/seed" use:enhance><button type="submit" class="primary">Add the 3 starting templates</button></form>
    {/if}
  </div>
  <p class="note">Placeholders: {'{name}'}, {'{format}'} and {'{channel}'}. Plain text substitution. Nothing is sent from here.</p>
  {#if form?.error}<p class="note error" role="alert">{form.error}</p>{/if}

  {#each data.templates as template (template.id)}
    <TemplateEditor {template} {variables} />
  {/each}
  <h3>New template</h3>
  <TemplateEditor template={null} {variables} />
{/if}
