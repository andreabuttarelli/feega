<script lang="ts">
  import { enhance } from '$app/forms';

  let { data, form } = $props();
</script>

<form method="post" action="?/import" enctype="multipart/form-data" class="import-form" data-testid="crm-import" use:enhance>
  <label class="filter"><span class="filter-label">CSV file</span><input type="file" name="file" accept=".csv,text/csv" required /></label>
  <label class="filter"><span class="filter-label">First action day</span><input type="date" name="next_action_at" value={data.firstDay} /></label>
  <button type="submit" class="primary">Import</button>
</form>
<p class="note">Known columns: name, company, role, email, website, source_url, profile_url, country, tags, score, notes, next_action, next_action_at, and the leads and intent leads sheets (name_handle, pain_quote, contact_route, flags, fit_1_5, email_first_line, email_subject). Anything else goes into notes. A route with an @ becomes the email, any other route the profile URL. Rows with an email or website already in the list are skipped. Every new row starts as a lead.</p>
{#if form?.error}
  <p class="note error" role="alert">{form.error}</p>
{:else if form?.added !== undefined}
  <p class="note" role="status" data-testid="crm-import-result">Added {form.added}. Duplicates {form.duplicates}. Skipped {form.skipped}.</p>
{/if}
