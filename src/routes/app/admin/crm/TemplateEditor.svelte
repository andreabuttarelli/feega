<script lang="ts">
  import { enhance } from '$app/forms';
  import { TemplateAudience, renderTemplate, type EmailTemplate, type TemplateVariables } from '$lib/crm/email-templates';

  let { template, variables }: { template: EmailTemplate | null; variables: TemplateVariables } = $props();

  let name = $state(template?.name ?? '');
  let audience = $state(template?.audience ?? TemplateAudience.Influencer);
  let subject = $state(template?.subject ?? '');
  let body = $state(template?.body ?? '');

  const preview = $derived(renderTemplate({ subject, body }, variables));
  const AUDIENCES = Object.values(TemplateAudience);
  const reset = () => ({ update }: { update: (options?: { reset: boolean }) => Promise<void> }) => update({ reset: template === null });
</script>

<section class="template" data-testid="crm-template">
  <form method="post" action={template ? '?/update' : '?/create'} class="fields" use:enhance={reset}>
    {#if template}<input type="hidden" name="id" value={template.id} />{/if}
    <label><span>Name</span><input name="name" bind:value={name} required /></label>
    <label><span>Audience</span>
      <select name="audience" bind:value={audience}>
        {#each AUDIENCES as entry (entry)}<option value={entry}>{entry}</option>{/each}
      </select>
    </label>
    <label class="wide"><span>Subject</span><input name="subject" bind:value={subject} required /></label>
    <label class="wide"><span>Body</span><textarea name="body" rows="10" bind:value={body} required></textarea></label>
    <button type="submit" class="save">{template ? 'Save' : 'Add template'}</button>
  </form>
  {#if template}
    <form method="post" action="?/delete" use:enhance class="inline">
      <input type="hidden" name="id" value={template.id} />
      <button type="submit" class="danger">Delete</button>
    </form>
  {/if}
  <div class="preview" data-testid="crm-template-preview">
    <h4>Preview</h4>
    <p class="preview-subject">{preview.subject}</p>
    <pre class="preview-body">{preview.body}</pre>
  </div>
</section>
