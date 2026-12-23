<script lang="ts">
  import { apiCall } from '$lib/api/client';
  import { Kind, hintOf, keysToSave, kindOf, pastedKeys, type Pasted } from '$lib/cloud-env/keys';

  type Props = { project: string; names: string[]; stopping: string[]; onsaved: () => void; onclose: () => void };

  let { project, names, stopping, onsaved, onclose }: Props = $props();

  const HTTP_OK = 200;
  const RESTART_PATH = '/api/cloud/sandbox/app';
  const SECRET_WARNING = 'Everyone who edits this project, and its agents, can use this key. Prefer a test key.';
  const SAFE: Record<Kind, string> = { [Kind.Public]: 'Public: safe to share', [Kind.Test]: 'Test key: safe to share', [Kind.Secret]: 'Secret' };

  let typed = $state<Record<string, string>>({});
  let pasted = $state<Pasted[]>([]);
  let pastedText = $state('');
  let saving = $state(false);
  let problem = $state<string | null>(null);

  const opened = $derived(stopping.length ? names.filter((name) => stopping.includes(name)) : names);
  const folded = $derived(names.filter((name) => !opened.includes(name)));
  const path = $derived(`/api/v1/projects/${project}/env`);
  const entries = $derived(keysToSave(typed, pasted));

  function read(text: string) {
    pasted = pastedKeys(text, names);
    pastedText = '';
  }

  async function drop(event: DragEvent) {
    event.preventDefault();
    const file = event.dataTransfer?.files[0];
    if (file) {
      read(await file.text());
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!entries.length || saving) {
      return;
    }

    saving = true;
    problem = null;
    const saved = await apiCall(path, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vars: entries }) });
    if (saved.status !== HTTP_OK) {
      problem = 'The keys could not be saved. Try again, or ask an owner of the team.';
      saving = false;
      return;
    }

    typed = {};
    pasted = [];
    await fetch(RESTART_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project }) }).catch(() => null);
    saving = false;
    onsaved();
  }
</script>

{#snippet fields(list: string[])}
  {#each list as name (name)}
    {@const hint = hintOf(name)}
    {@const value = typed[name] ?? ''}
    <label class="field">
      <span class="name">{name}</span>
      {#if hint}<span class="hint">{hint}</span>{/if}
      <input type="password" autocomplete="off" spellcheck="false" bind:value={typed[name]} data-testid="keys-field-{name}" />
      {#if value && kindOf(name, value) === Kind.Secret}
        <span class="warn" data-testid="keys-warning-{name}">{SECRET_WARNING}</span>
      {:else if value}
        <span class="safe">{SAFE[kindOf(name, value)]}</span>
      {/if}
    </label>
  {/each}
{/snippet}

<div class="scrim" role="presentation">
  <form class="panel" role="dialog" aria-modal="true" aria-label="Add the keys" onsubmit={save} data-testid="keys-panel">
    <h2>Add the keys</h2>
    <p class="lead">Values are saved encrypted and are never shown again.</p>

    <section class="paste" ondragover={(event) => event.preventDefault()} ondrop={drop} aria-label="Paste your .env file">
      <h3>Paste your .env file</h3>
      <textarea rows="4" spellcheck="false" placeholder="Paste it here, or drop the file. Only the names this site uses are kept." bind:value={pastedText} onpaste={(event) => (event.preventDefault(), read(event.clipboardData?.getData('text') ?? ''))} data-testid="keys-paste"></textarea>
      {#if pastedText}<button type="button" class="quiet" onclick={() => read(pastedText)}>Read it</button>{/if}
      {#if pasted.length}
        <ul class="found" data-testid="keys-found">
          {#each pasted as key (key.name)}
            <li>
              <label>
                <input type="checkbox" bind:checked={key.include} data-testid="keys-include-{key.name}" />
                <span class="name">{key.name}</span>
                <span class="mask">••••••••</span>
                <span class={key.kind === Kind.Secret ? 'warn' : 'safe'}>{SAFE[key.kind]}</span>
              </label>
              {#if key.kind === Kind.Secret}<span class="warn small">{SECRET_WARNING}</span>{/if}
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <h3>Or add them one by one</h3>
    {@render fields(opened)}
    {#if folded.length}
      <details class="other">
        <summary>Other keys, not needed to start</summary>
        {@render fields(folded)}
      </details>
    {/if}

    {#if problem}<p class="warn" role="alert">{problem}</p>{/if}

    <div class="actions">
      <button type="button" class="quiet" onclick={onclose}>Cancel</button>
      <button type="submit" class="fd-pill primary" disabled={!entries.length || saving} data-testid="keys-save">{saving ? 'Saving' : 'Save and restart'}</button>
    </div>
  </form>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    padding: 16px;
    background: rgb(0 0 0 / 0.6);
  }

  .panel {
    box-sizing: border-box;
    width: min(520px, 100%);
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
    display: grid;
    gap: 14px;
    padding: 20px;
    border: 1px solid rgb(255 255 255 / 0.14);
    border-radius: 16px;
    background: rgb(24 24 24);
    color: #fff;
    font-family: var(--sans);
  }

  h2,
  h3,
  p {
    margin: 0;
  }

  h2 {
    font-size: 20px;
  }

  h3 {
    font-size: 14px;
  }

  .lead {
    font-size: 13px;
    color: rgb(255 255 255 / 0.7);
  }

  .field {
    display: grid;
    gap: 4px;
  }

  .name {
    font-family: ui-monospace, monospace;
    font-size: 13px;
  }

  .hint,
  .small {
    font-size: 12px;
    color: rgb(255 255 255 / 0.7);
  }

  .other summary {
    cursor: pointer;
    margin-bottom: 8px;
    font-size: 13px;
    color: rgb(255 255 255 / 0.75);
  }

  .other {
    display: grid;
    gap: 14px;
  }

  input[type='password'],
  textarea,
  button {
    font: inherit;
  }

  input[type='password'],
  textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 8px 10px;
    border: 1px solid rgb(255 255 255 / 0.2);
    border-radius: 10px;
    background: rgb(255 255 255 / 0.06);
    color: #fff;
    font: inherit;
  }

  .warn {
    font-size: 12px;
    color: #ffb4a8;
  }

  .safe {
    font-size: 12px;
    color: #9ee5b4;
  }

  .found {
    display: grid;
    gap: 8px;
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
  }

  .found label {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .mask {
    color: rgb(255 255 255 / 0.5);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
  }

  .quiet {
    border: 0;
    background: transparent;
    color: rgb(255 255 255 / 0.7);
  }
</style>
