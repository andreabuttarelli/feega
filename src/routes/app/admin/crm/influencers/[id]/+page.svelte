<script lang="ts">
  import { enhance } from '$app/forms';
  import { CRM_HOME } from '$lib/admin/pages';
  import { shortDay } from '$lib/crm/format';
  import { COST_STATUSES, INFLUENCER_EVENT_LABELS, InfluencerEventKind, PLATFORMS, influencerStageLabel } from '$lib/crm/influencers';
  import Unavailable from '../../Unavailable.svelte';

  let { data, form } = $props();

  const TEXT_FIELDS = [
    ['name', 'Name'],
    ['url', 'URL'],
    ['audience', 'Audience'],
    ['topic', 'Topic'],
    ['cost_note', 'Cost note'],
    ['cost_source_url', 'Cost source URL'],
    ['contact_email', 'Contact email'],
    ['contact_url', 'Contact URL'],
    ['country', 'Country']
  ] as const;

  const influencer = $derived(data.selected?.influencer);
  const events = $derived(data.selected?.events ?? []);
  const valueOf = (name: (typeof TEXT_FIELDS)[number][0]) =>
    influencer
      ? ({ name: influencer.name, url: influencer.url, audience: influencer.audience, topic: influencer.topic, cost_note: influencer.costNote, cost_source_url: influencer.costSourceUrl, contact_email: influencer.contactEmail, contact_url: influencer.contactUrl, country: influencer.country }[name] ?? '')
      : '';

  let copied = $state(false);
  const copy = async (subject: string, body: string) => {
    await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
    copied = true;
  };
  const submitOnChange = (event: Event) => (event.currentTarget as HTMLFormElement).requestSubmit();
  const stamp = (at: string) => `${shortDay(at)} ${at.slice(11, 16)}`;
</script>

{#if data.unavailable}
  <Unavailable />
{:else if influencer}
  <section class="detail" data-testid="crm-influencer">
    <a class="back-link" href="{CRM_HOME}/influencers">All influencers</a>
    <header>
      <h2>{influencer.name}</h2>
      <span class="stage" data-stage={influencer.stage}>{influencerStageLabel(influencer.stage)}</span>
    </header>

    {#if form?.error}<p class="note error" role="alert">{form.error}</p>{/if}

    <div class="quick" data-testid="crm-influencer-quick">
      <form method="post" action="?/log" use:enhance>
        <input type="hidden" name="kind" value={InfluencerEventKind.EmailSent} />
        <button type="submit">Log email sent</button>
      </form>
      <form method="post" action="?/log" use:enhance>
        <input type="hidden" name="kind" value={InfluencerEventKind.Reply} />
        <button type="submit">Log reply</button>
      </form>
    </div>

    {#key `${influencer.id}:${influencer.updatedAt}`}
      <form method="post" action="?/update" use:enhance={() => async ({ update }) => update({ reset: false })} class="fields" onchange={submitOnChange} data-testid="crm-influencer-fields">
        {#each TEXT_FIELDS as [name, label] (name)}
          <label><span>{label}</span><input {name} value={valueOf(name)} /></label>
        {/each}
        <label><span>Platform</span>
          <select name="platform">
            {#each PLATFORMS as entry (entry.id)}<option value={entry.id} selected={influencer.platform === entry.id}>{entry.label}</option>{/each}
          </select>
        </label>
        <label><span>Cost (€)</span><input type="number" name="cost_eur" min="0" step="any" value={influencer.costEur ?? ''} /></label>
        <label><span>Cost status</span>
          <select name="cost_status">
            {#each COST_STATUSES as entry (entry.id)}<option value={entry.id} selected={influencer.costStatus === entry.id}>{entry.label}</option>{/each}
          </select>
        </label>
        <label><span>Fit</span>
          <select name="fit_score">
            <option value="" selected={influencer.fitScore === null}>—</option>
            {#each [1, 2, 3, 4, 5] as score (score)}<option value={score} selected={influencer.fitScore === score}>{score}</option>{/each}
          </select>
        </label>
        <label><span>Avg views or opens</span><input type="number" name="avg_views" min="0" step="1" value={influencer.avgViews ?? ''} /></label>
        <label><span>Reach per placement</span><input type="number" name="reach" min="0" step="1" value={influencer.reach ?? ''} /></label>
        <label><span>Avg comments</span><input type="number" name="avg_comments" min="0" step="1" value={influencer.avgComments ?? ''} /></label>
        <label><span>Engagement (%)</span><input type="number" name="engagement_rate" min="0" max="100" step="any" value={influencer.engagementRate ?? ''} /></label>
        <label><span>Metrics source URL</span><input name="metrics_source_url" value={influencer.metricsSourceUrl ?? ''} /></label>
        <label><span>Metrics note</span><input name="metrics_note" value={influencer.metricsNote ?? ''} /></label>
        <label class="wide"><span>Why</span><textarea name="why" rows="3">{influencer.why}</textarea></label>
        <label class="wide"><span>Notes</span><textarea name="notes" rows="6">{influencer.notes}</textarea></label>
        <button type="submit" class="save">Save</button>
      </form>
    {/key}

    <h3>Email</h3>
    <div class="prepare" data-testid="crm-prepare">
      <form method="post" action="?/prepare" use:enhance={() => async ({ update }) => update({ reset: false })} class="note-form">
        <select name="template_id" aria-label="Template" required>
          {#each data.templates as template (template.id)}<option value={template.id}>{template.name}</option>{/each}
        </select>
        <button type="submit">Prepare email</button>
      </form>
      {#if data.templates.length === 0}<p class="note">No templates yet. Add them in <a href="{CRM_HOME}/templates">Email templates</a>.</p>{/if}
      {#if form?.email}
        <div class="prepared" data-testid="crm-prepared">
          <p class="preview-subject">{form.email.subject}</p>
          <pre class="preview-body">{form.email.body}</pre>
          <button type="button" onclick={() => copy(form.email.subject, form.email.body)}>{copied ? 'Copied' : 'Copy'}</button>
          <form method="post" action="?/sent" use:enhance class="inline">
            <input type="hidden" name="subject" value={form.email.subject} />
            <input type="hidden" name="body" value={form.email.body} />
            <button type="submit">Mark as sent</button>
          </form>
        </div>
      {/if}
    </div>

    <h3>Events</h3>
    <form method="post" action="?/log" use:enhance class="note-form">
      <select name="kind" aria-label="Kind">
        {#each Object.values(InfluencerEventKind) as kind (kind)}<option value={kind}>{INFLUENCER_EVENT_LABELS[kind]}</option>{/each}
      </select>
      <input name="body" placeholder="What happened" aria-label="What happened" />
      <button type="submit">Add</button>
    </form>
    <ol class="timeline" data-testid="crm-influencer-events">
      {#each events as item (item.id)}
        <li data-kind={item.kind}>
          <span class="kind">{INFLUENCER_EVENT_LABELS[item.kind]}</span>
          <span class="body">{item.body}</span>
          <time datetime={item.at}>{stamp(item.at)}</time>
        </li>
      {:else}
        <li class="sub">No history yet.</li>
      {/each}
    </ol>
  </section>
{/if}
