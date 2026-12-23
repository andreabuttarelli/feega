<script lang="ts">
  import { onMount } from 'svelte';
  import { apiCall } from '$lib/api/client';
  import { Alert, type KeysAlert } from '$lib/cloud/client/keys-alert';
  import { agentPrompt } from '$lib/cloud-env/agent-prompt';
  import { dragCarriesFiles, labelOf, pastedSources, sourcesOf } from '$lib/cloud-env/browser-intake';
  import { REFUSAL_TEXT, intakeOf, saveLabel, tickedOf, type Source } from '$lib/cloud-env/intake';
  import { Kind, hintOf, kindOf, type Pasted } from '$lib/cloud-env/keys';

  type Props = {
    alert: KeysAlert;
    project: string;
    projectName: string;
    starting: boolean;
    asked: boolean;
    onsaved: () => void;
    onclose: () => void;
    onask: () => void;
  };

  let { alert, project, projectName, starting, asked, onsaved, onclose, onask }: Props = $props();

  const HTTP_OK = 200;
  const RESTART_PATH = '/api/cloud/sandbox/app';
  const SECRET_WARNING = 'Everyone who edits this project, and its agents, can use this key. Prefer a test key.';
  const KIND_LABEL: Record<Kind, string> = { [Kind.Public]: 'Public, safe to share', [Kind.Test]: 'Test key, safe to share', [Kind.Secret]: 'Secret' };

  let found = $state<Pasted[] | null>(null);
  let readLabel = $state('');
  let missing = $state<string[]>([]);
  let refusal = $state<string | null>(null);
  let typed = $state<Record<string, string>>({});
  let dragging = $state(false);
  let dragDepth = 0;
  let oneByOne = $state(false);
  let agentOpen = $state(false);
  let copied = $state(false);
  let saving = $state(false);
  let problem = $state<string | null>(null);
  let mac = $state(false);
  let picker: HTMLInputElement | undefined = $state();

  const askTeam = $derived(alert.kind === Alert.AskTeam);
  const needed = $derived(alert.stopping.length ? alert.stopping : alert.names);
  const others = $derived(alert.names.filter((name) => !needed.includes(name)));
  const fields = $derived(oneByOne ? needed : found ? missing : []);
  const folded = $derived(oneByOne ? others : []);
  const entries = $derived(tickedOf(found ?? [], typed));
  const prompt = $derived(agentPrompt(projectName));
  const hasSecret = $derived((found ?? []).some((row) => row.kind === Kind.Secret));
  const readyCount = $derived(entries.length);
  const paste = $derived(mac ? 'Cmd V' : 'Ctrl V');
  const busy = $derived(saving || starting);

  onMount(() => {
    mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  });

  async function take(sources: Source[]) {
    const result = intakeOf(sources, alert.names, needed);
    if (!result.ok) {
      refusal = REFUSAL_TEXT[result.refusal];
      return;
    }

    refusal = null;
    found = result.found;
    missing = result.missing;
    readLabel = labelOf(sources);
    dragging = false;
    dragDepth = 0;
  }

  async function takeFiles(files: FileList | File[] | null | undefined) {
    const list = Array.from(files ?? []);
    if (list.length) {
      await take(await sourcesOf(list));
    }
  }

  function over(event: DragEvent) {
    if (askTeam || busy || !dragCarriesFiles(event.dataTransfer?.types ?? [])) {
      return;
    }

    event.preventDefault();
  }

  function enter(event: DragEvent) {
    if (askTeam || busy || !dragCarriesFiles(event.dataTransfer?.types ?? [])) {
      return;
    }

    dragDepth += 1;
    dragging = true;
  }

  function leave() {
    dragDepth = Math.max(0, dragDepth - 1);
    dragging = dragDepth > 0;
  }

  async function drop(event: DragEvent) {
    if (askTeam || busy || !dragCarriesFiles(event.dataTransfer?.types ?? [])) {
      return;
    }

    event.preventDefault();
    dragDepth = 0;
    dragging = false;
    await takeFiles(event.dataTransfer?.files);
  }

  async function pasted(event: ClipboardEvent) {
    const target = event.target as HTMLElement | null;
    if (askTeam || busy || target?.closest('input, textarea')) {
      return;
    }

    event.preventDefault();
    const files = event.clipboardData?.files;
    if (files?.length) {
      await takeFiles(files);
      return;
    }

    await take(pastedSources(event.clipboardData?.getData('text') ?? ''));
  }

  function key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      onclose();
    }
  }

  async function chosen() {
    await takeFiles(picker?.files);
    if (picker) {
      picker.value = '';
    }
  }

  async function copy() {
    await navigator.clipboard?.writeText(prompt).catch(() => undefined);
    copied = true;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!entries.length || busy) {
      return;
    }

    saving = true;
    problem = null;
    const saved = await apiCall(`/api/v1/projects/${project}/env`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vars: entries }) });
    if (saved.status !== HTTP_OK) {
      problem = 'The keys could not be saved. Try again, or ask an owner of the team.';
      saving = false;
      return;
    }

    found = null;
    typed = {};
    await fetch(RESTART_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project }) }).catch(() => null);
    saving = false;
    onsaved();
  }
</script>

<svelte:window ondragenter={enter} ondragover={over} ondragleave={leave} ondrop={drop} onpaste={pasted} onkeydown={key} />

{#snippet fieldList(list: string[])}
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
        <span class="safe">{KIND_LABEL[kindOf(name, value)]}</span>
      {/if}
    </label>
  {/each}
{/snippet}

<div class="scrim" class:dragging role="presentation" data-testid="keys-scrim">
  <form class="card" role="dialog" aria-modal="true" aria-labelledby="keys-title" onsubmit={save} data-testid="keys-dialog" data-kind={alert.kind}>
    <header>
      <h2 id="keys-title">{alert.title}</h2>
      <button type="button" class="x" aria-label="Close" onclick={onclose} data-testid="keys-close">&times;</button>
    </header>

    {#if !starting}<p class="lead">{alert.message}</p>{/if}

    {#if starting}
      <div class="starting" role="status" data-testid="keys-starting">
        <span class="spinner" aria-hidden="true"></span>
        <p>Starting the site</p>
        <p class="hint">This closes by itself when the page works.</p>
      </div>
    {:else if !askTeam}
      {#if agentOpen}
        <section class="agent" aria-label="Prompt for your agent" data-testid="keys-prompt">
          <p class="small">Paste this in Claude Code, Codex or Cursor on your computer. It never reads the file.</p>
          <blockquote>{prompt}</blockquote>
          <div class="agent-actions">
            <button type="button" class="fd-pill primary" onclick={copy} data-testid="keys-copy">{copied ? 'Copied' : 'Copy the prompt'}</button>
            <button type="button" class="link" onclick={() => (agentOpen = false)} data-testid="keys-back">Back</button>
          </div>
        </section>
      {:else if found}
        <div class="read" data-testid="keys-read">
          <span>Read {readLabel}, {found.length} {found.length === 1 ? 'key' : 'keys'}.</span>
          <button type="button" class="link" onclick={() => picker?.click()} data-testid="keys-choose">Choose another file</button>
        </div>
      {:else}
        <div class="drop" class:over={dragging} data-testid="keys-drop">
          <p class="big">{dragging ? 'Let go to read it' : 'Drop your .env file here'}</p>
          <button type="button" class="fd-pill primary" onclick={() => picker?.click()} data-testid="keys-choose">Choose the file</button>
          {#if mac}<p class="small">Can't see it? Press Cmd Shift . to show hidden files.</p>{/if}
          <p class="small">Or paste its text with {paste} anywhere here.</p>
        </div>
      {/if}
      <input bind:this={picker} type="file" multiple hidden onchange={chosen} data-testid="keys-file" />

      {#if refusal}<p class="warn" role="alert" data-testid="keys-refusal">{refusal}</p>{/if}

      {#if found && !agentOpen}
        <section aria-label="Keys found">
          <h3>Found in your file</h3>
          <ul class="found" data-testid="keys-found">
            {#each found as row (row.name)}
              <li>
                <label>
                  <input type="checkbox" bind:checked={row.include} data-testid="keys-include-{row.name}" />
                  <span class="name">{row.name}</span>
                  {#if needed.includes(row.name)}<span class="tag">needed to start</span>{/if}
                  <span class="mask">••••••••</span>
                  <span class={row.kind === Kind.Secret ? 'warn' : 'safe'}>{KIND_LABEL[row.kind]}</span>
                </label>
              </li>
            {/each}
          </ul>
          {#if hasSecret}<p class="warn secret-note" data-testid="keys-secret-note">Secret keys are off. {SECRET_WARNING}</p>{/if}
        </section>
      {/if}

      {#if fields.length && !agentOpen}
        <section aria-label="Keys to type">
          <h3>{found ? 'Still missing' : 'Add them one by one'}</h3>
          {@render fieldList(fields)}
        </section>
      {/if}

      {#if folded.length && !agentOpen}
        <details class="other">
          <summary>Other keys, not needed to start</summary>
          {@render fieldList(folded)}
        </details>
      {/if}

      {#if problem}<p class="warn" role="alert">{problem}</p>{/if}

      {#if !agentOpen}
        <div class="ways">
          {#if !oneByOne}<button type="button" class="link" onclick={() => (oneByOne = true)} data-testid="keys-one">Add them one by one</button>{/if}
          <button type="button" class="link" onclick={onask} data-testid="keys-ask">{asked ? 'Link copied' : 'Ask a teammate'}</button>
          <button type="button" class="link" onclick={() => (agentOpen = true)} data-testid="keys-agent">Ask your agent</button>
        </div>
      {/if}

      {#if readyCount > 0 && !agentOpen}
        <div class="actions">
          <button type="submit" class="fd-pill primary" disabled={busy} data-testid="keys-save">{saving ? 'Saving' : saveLabel(readyCount)}</button>
        </div>
      {/if}
    {/if}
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
    background: rgb(0 0 0 / 0.62);
    font-family: var(--sans);
  }

  .card {
    box-sizing: border-box;
    width: min(560px, 100%);
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
    display: grid;
    gap: 16px;
    padding: 24px;
    border: 1px solid rgb(255 255 255 / 0.12);
    border-radius: 20px;
    background: rgb(24 24 24);
    box-shadow: 0 24px 80px rgb(0 0 0 / 0.55);
    color: #fff;
  }

  header {
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: 12px;
  }

  h2,
  h3,
  p {
    margin: 0;
  }

  h2 {
    font-size: 22px;
    letter-spacing: -0.03em;
  }

  h3 {
    margin-bottom: 8px;
    font-size: 14px;
  }

  .lead {
    font-size: 15px;
    color: rgb(255 255 255 / 0.75);
  }

  .x {
    border: 0;
    background: transparent;
    color: rgb(255 255 255 / 0.75);
    font: inherit;
    font-size: 26px;
    line-height: 1;
    cursor: pointer;
  }

  .drop {
    display: grid;
    justify-items: center;
    gap: 12px;
    padding: 36px 16px;
    border: 2px dashed rgb(255 255 255 / 0.28);
    border-radius: 16px;
    background: rgb(255 255 255 / 0.03);
    text-align: center;
    transition: border-color 120ms, background 120ms;
  }

  .drop.over {
    border-color: #ff6a1a;
    background: rgb(255 106 26 / 0.14);
  }

  .big {
    font-size: 18px;
    font-weight: 600;
  }

  .small,
  .hint {
    font-size: 12px;
    color: rgb(255 255 255 / 0.7);
  }

  .starting {
    display: grid;
    justify-items: center;
    gap: 10px;
    padding: 36px 0;
    font-size: 18px;
  }

  .spinner {
    width: 28px;
    height: 28px;
    border: 3px solid rgb(255 255 255 / 0.2);
    border-top-color: #ff6a1a;
    border-radius: 50%;
    animation: turn 0.9s linear infinite;
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }

  .field {
    display: grid;
    gap: 4px;
    margin-bottom: 12px;
  }

  .name {
    font-family: ui-monospace, monospace;
    font-size: 13px;
  }

  .tag {
    padding: 1px 8px;
    border-radius: 999px;
    background: rgb(255 106 26 / 0.22);
    font-size: 11px;
  }

  input[type='password'] {
    box-sizing: border-box;
    width: 100%;
    padding: 9px 12px;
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

  .mask {
    color: rgb(255 255 255 / 0.6);
  }

  .found {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .found label {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .other summary {
    margin-bottom: 8px;
    cursor: pointer;
    font-size: 13px;
    color: rgb(255 255 255 / 0.75);
  }

  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
  }

  .link {
    padding: 0;
    border: 0;
    background: transparent;
    color: rgb(255 255 255 / 0.8);
    font: inherit;
    font-size: 14px;
    text-decoration: underline;
    cursor: pointer;
  }

  .read {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    padding: 10px 14px;
    border-radius: 12px;
    background: rgb(255 255 255 / 0.05);
    font-size: 14px;
  }

  .agent-actions {
    display: flex;
    align-items: center;
    gap: 18px;
  }

  .secret-note {
    margin-top: 8px;
  }

  .agent {
    display: grid;
    gap: 10px;
    padding: 14px;
    border-radius: 12px;
    background: rgb(255 255 255 / 0.05);
  }

  blockquote {
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: rgb(255 255 255 / 0.9);
    user-select: all;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
  }

  .fd-pill {
    font: inherit;
  }

  .fd-pill.primary {
    color: #fff;
  }

  @media (max-width: 640px) {
    .scrim {
      padding: 0;
      place-items: stretch;
    }

    .card {
      width: 100%;
      max-height: none;
      height: 100dvh;
      border: 0;
      border-radius: 0;
      align-content: start;
    }
  }
</style>
