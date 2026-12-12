<script lang="ts">
  import { enhance } from '$app/forms';
  import { CRM_HOME } from '$lib/admin/pages';
  import { shortDay } from '$lib/crm/format';
  import { STAGES, stageLabel } from '$lib/crm/stages';
  import { EventKind } from '$lib/crm/types';
  import Unavailable from '../../Unavailable.svelte';

  let { data, form } = $props();

  const KIND_LABELS: Record<EventKind, string> = {
    [EventKind.EmailSent]: 'Email sent',
    [EventKind.Reply]: 'Reply',
    [EventKind.Call]: 'Call',
    [EventKind.Note]: 'Note',
    [EventKind.StageChange]: 'Stage'
  };

  const FIELDS = [
    ['name', 'Name'],
    ['company', 'Company'],
    ['role', 'Role'],
    ['email', 'Email'],
    ['website', 'Website'],
    ['source_url', 'Source URL'],
    ['profile_url', 'Profile URL'],
    ['country', 'Country']
  ] as const;

  const contact = $derived(data.selected?.contact);
  const events = $derived(data.selected?.events ?? []);
  const valueOf = (name: (typeof FIELDS)[number][0]) =>
    contact
      ? ({ name: contact.name, company: contact.company, role: contact.role, email: contact.email, website: contact.website, source_url: contact.sourceUrl, profile_url: contact.profileUrl, country: contact.country }[name] ?? '')
      : '';

  const submitOnChange = (event: Event) => (event.currentTarget as HTMLFormElement).requestSubmit();
  const stamp = (at: string) => `${shortDay(at)} ${at.slice(11, 16)}`;
</script>

{#if data.unavailable}
  <Unavailable />
{:else if contact}
  <section class="detail" data-testid="crm-contact">
    <a class="back-link" href="{CRM_HOME}/contacts">All contacts</a>
    <header>
      <h2>{contact.name}</h2>
      <span class="stage" data-stage={contact.stage}>{stageLabel(contact.stage)}</span>
    </header>

    {#if form?.error}<p class="note error" role="alert">{form.error}</p>{/if}

    <div class="quick" data-testid="crm-quick">
      <form method="post" action="?/log" use:enhance>
        <input type="hidden" name="kind" value={EventKind.EmailSent} />
        <button type="submit">Log email sent</button>
      </form>
      <form method="post" action="?/log" use:enhance>
        <input type="hidden" name="kind" value={EventKind.Reply} />
        <button type="submit">Log reply</button>
      </form>
      <form method="post" action="?/book" use:enhance class="inline">
        <input type="date" name="next_action_at" min={data.today} required aria-label="Call date" />
        <button type="submit">Book call</button>
      </form>
      <form method="post" action="?/move" use:enhance class="inline" onchange={submitOnChange}>
        <select name="stage" aria-label="Move to stage">
          <option value="" disabled selected>Move to stage…</option>
          {#each STAGES.filter((entry) => entry.id !== contact.stage) as entry (entry.id)}
            <option value={entry.id}>{entry.label}</option>
          {/each}
        </select>
        <noscript><button type="submit">Move</button></noscript>
      </form>
    </div>

    {#key `${contact.id}:${contact.updatedAt}`}
      <form method="post" action="?/update" use:enhance={() => async ({ update }) => update({ reset: false })} class="fields" onchange={submitOnChange} data-testid="crm-fields">
        {#each FIELDS as [name, label] (name)}
          <label><span>{label}</span><input {name} value={valueOf(name)} /></label>
        {/each}
        <label><span>Tags</span><input name="tags" value={contact.tags.join(', ')} placeholder="agency, it" /></label>
        <label><span>Score</span>
          <select name="score">
            <option value="" selected={contact.score === null}>—</option>
            {#each [1, 2, 3, 4, 5] as score (score)}<option value={score} selected={contact.score === score}>{score}</option>{/each}
          </select>
        </label>
        <label><span>Next action</span><input name="next_action" value={contact.nextAction ?? ''} /></label>
        <label><span>Due</span><input type="date" name="next_action_at" value={contact.nextActionAt ?? ''} /></label>
        <label class="wide"><span>Notes</span><textarea name="notes" rows="6">{contact.notes}</textarea></label>
        <button type="submit" class="save">Save</button>
      </form>
    {/key}

    <h3>Timeline</h3>
    <form method="post" action="?/log" use:enhance class="note-form">
      <select name="kind" aria-label="Kind">
        <option value={EventKind.Note}>Note</option>
        <option value={EventKind.Call}>Call</option>
        <option value={EventKind.EmailSent}>Email sent</option>
        <option value={EventKind.Reply}>Reply</option>
      </select>
      <input name="body" placeholder="What happened" aria-label="What happened" />
      <button type="submit">Add</button>
    </form>
    <ol class="timeline" data-testid="crm-timeline">
      {#each events as item (item.id)}
        <li data-kind={item.kind}>
          <span class="kind">{KIND_LABELS[item.kind]}</span>
          <span class="body">{item.body}</span>
          <time datetime={item.at}>{stamp(item.at)}</time>
        </li>
      {:else}
        <li class="sub">No history yet.</li>
      {/each}
    </ol>
  </section>
{/if}
