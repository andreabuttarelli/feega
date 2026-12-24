<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { apiCall } from '$lib/api/client';
  import { Alert, type KeysAlert } from '$lib/cloud/client/keys-alert';
  import { agentPrompt } from '$lib/cloud-env/agent-prompt';
  import { dragCarriesFiles, pastedSources, sourcesOf } from '$lib/cloud-env/browser-intake';
  import { Screen, headingOf, screenOf, secretLine } from '$lib/cloud-env/dialog-model';
  import { REFUSAL_TEXT, intakeOf, tickedOf, type Source } from '$lib/cloud-env/intake';
  import { writeKeys } from '$lib/cloud-env/manage-save';
  import { droppedOf, manageRowsOf, planOf, replaceLine, type Edit } from '$lib/cloud-env/manage-model';
  import { parseDotenv } from '$lib/cloud-env/vars';
  import KeysManageList from './KeysManageList.svelte';
  import { Kind, hintOf, plainName, type Pasted } from '$lib/cloud-env/keys';

  type Props = {
    alert: KeysAlert;
    project: string;
    projectName: string;
    starting: boolean;
    asked: boolean;
    manage?: { stored: string[]; needed: string[] } | null;
    onsaved: (restarted: boolean) => void;
    onclose: () => void;
    onask: () => void;
  };

  type Extra = Screen.Typing | Screen.Team | Screen.Agent;

  let { alert, project, projectName, starting, asked, manage = null, onsaved, onclose, onask }: Props = $props();

  const HTTP_OK = 200;
  const RESTART_PATH = '/api/cloud/sandbox/app';
  const FIND_FROM = 12;
  const END_SLACK_PX = 2;
  const SECRET_WARNING = 'Anyone who edits this project, and its agents, could use them. Add one only if a page needs it.';

  let found = $state<Pasted[] | null>(null);
  let missing = $state<string[]>([]);
  let refusal = $state<string | null>(null);
  let typed = $state<Record<string, string>>({});
  let dragging = $state(false);
  let dragDepth = 0;
  let view = $state<Extra | null>(null);
  let copied = $state(false);
  let saving = $state(false);
  let problem = $state<string | null>(null);
  let mac = $state(false);
  let cancelled = $state(false);
  let secretsOpen = $state(false);
  let edits = $state<Edit[]>([]);
  let agentCode = $state<string | null>(null);
  let filter = $state('');
  let atEnd = $state(true);
  let picker: HTMLInputElement | undefined = $state();
  let scroller: HTMLElement | undefined = $state();

  const envPath = $derived(`/api/v1/projects/${project}/env`);
  const askTeam = $derived(alert.kind === Alert.AskTeam);
  const needed = $derived(alert.stopping.length ? alert.stopping : alert.names);
  const entries = $derived(tickedOf(found ?? [], typed));
  const left = $derived(needed.filter((name) => !entries.some((entry) => entry.key === name)).length);
  const managing = $derived(manage !== null);
  const screen = $derived(screenOf({ starting, view, hasFile: found !== null, missing: missing.length, managing }));
  const manageRows = $derived(manage ? manageRowsOf(manage) : []);
  const plan = $derived(planOf({ stored: manage?.stored ?? [], changes: edits }));
  const replaced = $derived(droppedOf(found ?? [], manage?.stored ?? []).filter((row) => row.replaces).length);
  const rows = $derived(found ?? []);
  const above = $derived(rows.filter((row) => row.kind !== Kind.Secret || needed.includes(row.name)));
  const secrets = $derived(rows.filter((row) => row.kind === Kind.Secret && !needed.includes(row.name)));
  const crowded = $derived(above.length + secrets.length > FIND_FROM);
  const shownAbove = $derived(above.filter((row) => matches(row.name)));
  const shownSecrets = $derived(secrets.filter((row) => matches(row.name)));
  const secretAdded = $derived(secrets.filter((row) => row.include).length);
  const secretText = $derived(secretLine({ left: secrets.length - secretAdded, added: secretAdded, needed: above.some((row) => row.kind === Kind.Secret) }));
  const base = $derived({ title: alert.title, lead: refusal ?? alert.message });
  const heading = $derived(headingOf(screen, left, base));
  const lead = $derived(screen === Screen.Replace ? replaceLine(replaced) : screen === Screen.Ready && crowded ? `${rows.length} keys. ${heading.lead}` : heading.lead);
  const canStart = $derived(screen === Screen.Manage ? plan.restarts : screen === Screen.Replace ? entries.length > 0 : left === 0 && entries.length > 0);
  const listed = $derived(screen === Screen.Ready || screen === Screen.Replace);
  const prompt = $derived(agentPrompt(projectName, agentCode));
  const typedNames = $derived(screen === Screen.Typing ? needed : screen === Screen.Left ? missing : []);
  const busy = $derived(saving || starting);
  const folded = $derived(secrets.length > 0 && (screen === Screen.Ready || screen === Screen.Left || screen === Screen.Replace));

  function matches(name: string): boolean {
    const wanted = filter.trim().toLowerCase();

    return !wanted || name.toLowerCase().includes(wanted) || plainName(name).toLowerCase().includes(wanted);
  }

  function measure() {
    atEnd = !scroller || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - END_SLACK_PX;
  }

  $effect(() => {
    void [screen, rows.length, secretsOpen, filter, typedNames.length];
    tick().then(measure);
  });

  onMount(() => {
    mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  });

  function take(sources: Source[]) {
    const wanted = managing ? sources.flatMap((source) => parseDotenv(source.text).map(({ key }) => key)) : alert.names;
    const result = intakeOf(sources, wanted, needed);
    if (!result.ok) {
      refusal = REFUSAL_TEXT[result.refusal];
      return;
    }

    refusal = null;
    view = null;
    found = result.found.map((row) => (needed.includes(row.name) ? { ...row, include: true } : row));
    missing = result.missing;
    dragging = false;
    dragDepth = 0;
    secretsOpen = false;
    filter = '';
  }

  async function takeFiles(files: FileList | File[] | null | undefined) {
    const list = Array.from(files ?? []);
    if (list.length) {
      take(await sourcesOf(list));
    }
  }

  const accepts = (event: DragEvent): boolean => !askTeam && !busy && dragCarriesFiles(event.dataTransfer?.types ?? []);

  function over(event: DragEvent) {
    if (accepts(event)) {
      event.preventDefault();
    }
  }

  function enter(event: DragEvent) {
    if (!accepts(event)) {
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
    if (!accepts(event)) {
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

    take(pastedSources(event.clipboardData?.getData('text') ?? ''));
  }

  function key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      onclose();
    }
  }

  async function chosen() {
    cancelled = false;
    await takeFiles(picker?.files);
    if (picker) {
      picker.value = '';
    }
  }

  function choose() {
    picker?.click();
  }

  async function copy(text: string, then: () => void) {
    await navigator.clipboard?.writeText(text).catch(() => undefined);
    then();
  }

  async function mintCode() {
    const minted = await apiCall<{ code?: string }>(`${envPath}/send-code`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ names: needed }) });
    agentCode = minted.status === HTTP_OK ? (minted.body.code ?? null) : null;
  }

  function show(next: Extra | null) {
    view = next;
    copied = false;
    if (next === Screen.Agent) {
      void mintCode();
    }
  }

  function flip(name: string) {
    found = (found ?? []).map((row) => (row.name === name ? { ...row, include: !row.include } : row));
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!canStart || busy) {
      return;
    }

    saving = true;
    problem = null;
    const { puts, removes } = screen === Screen.Manage ? plan : { puts: entries, removes: [] };
    if (!(await writeKeys(apiCall, envPath, { puts, removes }))) {
      problem = 'The keys could not be saved. Try again, or ask an owner of the team.';
      saving = false;
      return;
    }

    found = null;
    typed = {};
    edits = [];
    const restarted = await fetch(RESTART_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project }) }).then((reply) => reply.ok, () => false);
    saving = false;
    onsaved(restarted);
  }

  function back() {
    if (view) {
      show(null);
      return;
    }

    found = null;
  }
</script>

<svelte:window ondragenter={enter} ondragover={over} ondragleave={leave} ondrop={drop} onpaste={pasted} onkeydown={key} />

{#snippet foldBlock()}
  {#if secretsOpen}
    <div class="fold open" data-testid="keys-fold">
      <button type="button" class="fold-head" aria-expanded="true" onclick={() => (secretsOpen = false)}>
        <p><b>{secretText.title}</b><span>{SECRET_WARNING}</span></p>
        <svg class="chev up" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      {#each shownSecrets as row (row.name)}
        <div class="row inner">
          <p><b>{plainName(row.name)}</b><small>{row.name}</small></p>
          <button type="button" class="sw" class:on={row.include} role="switch" aria-checked={row.include} aria-label={plainName(row.name)} onclick={() => flip(row.name)} data-testid="keys-include-{row.name}"></button>
        </div>
      {/each}
    </div>
  {:else}
    <button type="button" class="fold" aria-expanded="false" onclick={() => (secretsOpen = true)} data-testid="keys-fold">
      <p><b>{secretText.title}</b><span>{secretText.text}</span></p>
      <svg class="chev" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
    </button>
  {/if}
{/snippet}

<div class="scrim" role="presentation" data-testid="keys-scrim">
  <form class="card" role="dialog" aria-modal="true" aria-labelledby="keys-title" onsubmit={save} data-testid="keys-dialog" data-screen={screen} data-kind={alert.kind}>
    <button type="button" class="round x" aria-label="Close" onclick={onclose} data-testid="keys-close">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m3 3 8 8M11 3l-8 8" /></svg>
    </button>

    <header>
      {#if view || (managing && screen === Screen.Replace)}
        <button type="button" class="round back" aria-label="Back" onclick={back} data-testid="keys-back">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
        </button>
      {/if}
      <h1 id="keys-title">{heading.title}</h1>
      <p class="lead" data-testid="keys-lead">{lead}</p>
    </header>

    <div class="scroll" class:fade={!atEnd} bind:this={scroller} onscroll={measure} tabindex="0" role="region" aria-label="Keys" data-testid="keys-scroll">
      {#if screen === Screen.Starting}
        <div class="spin" role="status" data-testid="keys-starting"><div class="bar"><i></i></div></div>
      {:else if askTeam}
        <span class="none"></span>
      {:else if screen === Screen.Manage}
        <KeysManageList rows={manageRows} bind:edits />
      {:else if screen === Screen.Drop}
        <div class="drop" class:on={dragging} data-testid="keys-drop">
          <svg width="52" height="46" viewBox="0 0 13 11" shape-rendering="crispEdges" aria-hidden="true"><path fill="var(--kd-accent)" d="M1 0h4v1h6v2h1v8H1z" /><path fill="var(--kd-well)" d="M2 1h3v1H2z" /><path fill="#ff8a3d" d="M3 4h7v5H3z" /></svg>
          <b>{dragging ? 'let go' : 'drop the file here'}</b>
          {#if !dragging}<button type="button" class="grey" onclick={choose} data-testid="keys-choose">choose the file</button>{/if}
          {#if cancelled && mac && !dragging}<span class="small" data-testid="keys-hidden-hint">Can't see it? Press Cmd Shift . to show hidden files.</span>{/if}
        </div>
        <div class="more" class:dim={dragging}>
          <button type="button" onclick={() => show(Screen.Typing)} data-testid="keys-one">type them in</button>
          <button type="button" onclick={onask} data-testid="keys-ask">{asked ? 'link copied' : 'ask a teammate'}</button>
          <button type="button" onclick={() => show(Screen.Agent)} data-testid="keys-agent">ask your agent</button>
        </div>
      {:else if screen === Screen.Team}
        <p class="note">The link opens this dialog for them.</p>
        <button type="button" class="btn" onclick={onask} data-testid="keys-copy-link">{asked ? 'link copied' : 'copy the link'}</button>
      {:else if screen === Screen.Agent}
        <blockquote data-testid="keys-prompt">{prompt}</blockquote>
        <button type="button" class="btn" onclick={() => copy(prompt, () => (copied = true))} data-testid="keys-copy">{copied ? 'copied' : 'copy the prompt'}</button>
      {:else}
        {#if listed && crowded}
          <input type="search" class="find" placeholder="find a key" aria-label="Find a key" bind:value={filter} data-testid="keys-find" />
        {/if}
        {#if listed}
          <div class="rows" class:crowded data-testid="keys-found">
            {#each shownAbove as row (row.name)}
              <div class="row">
                <p><b>{plainName(row.name)}</b><small>{screen === Screen.Replace ? (manage?.stored.includes(row.name) ? 'replaces the current one' : 'new') : row.name}</small></p>
                <button type="button" class="tick" class:on={row.include} role="checkbox" aria-checked={row.include} aria-label={plainName(row.name)} onclick={() => flip(row.name)} data-testid="keys-include-{row.name}">
                  {#if row.include}
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.4 6 10.2 11 4.4" /></svg>
                  {/if}
                </button>
              </div>
            {/each}
          </div>
        {/if}
        {#each typedNames as name (name)}
          {@const hint = hintOf(name)}
          <label class="need">
            <b>{plainName(name)}</b>
            <small>{name}</small>
            {#if hint}<span>{hint}</span>{/if}
            <input type="password" autocomplete="off" spellcheck="false" placeholder="paste it here" bind:value={typed[name]} data-testid="keys-field-{name}" />
          </label>
        {/each}
        {#if folded && secretsOpen}{@render foldBlock()}{/if}
      {/if}
    </div>

    {#if screen === Screen.Manage || screen === Screen.Replace}
      <footer>
        {#if folded && !secretsOpen}{@render foldBlock()}{/if}
        {#if problem}<p class="note" role="alert">{problem}</p>{/if}
        <button type="submit" class="btn wide" class:off={!canStart} disabled={!canStart || busy} data-testid="keys-save">{saving ? 'saving' : 'save and restart the site'}</button>
        <button type="button" class="file" onclick={choose} data-testid="keys-another">{screen === Screen.Manage ? 'or drop your .env file' : 'use another file'}</button>
      </footer>
    {:else if !askTeam && (screen === Screen.Ready || screen === Screen.Left || screen === Screen.Typing)}
      <footer>
        {#if folded && !secretsOpen}{@render foldBlock()}{/if}
        {#if problem}<p class="note" role="alert">{problem}</p>{/if}
        <button type="submit" class="btn wide" class:off={!canStart} disabled={!canStart || busy} data-testid="keys-save">{saving ? 'saving' : 'start the site'}</button>
        {#if screen !== Screen.Typing}<button type="button" class="file" onclick={choose} data-testid="keys-another">use another file</button>{/if}
      </footer>
    {/if}

    <input bind:this={picker} type="file" multiple hidden onchange={chosen} oncancel={() => (cancelled = true)} data-testid="keys-file" />
  </form>
</div>

<style>
  .scrim {
    --kd-card: #191919;
    --kd-line: #2c2c2c;
    --kd-well: #111;
    --kd-chip: #262626;
    --kd-fold: #212121;
    --kd-row: #272727;
    --kd-soft: #a8a49c;
    --kd-faint: #8b877f;
    --kd-code: #7d7971;
    --kd-ink: #f1efe9;
    --kd-accent: var(--sx-accent, #ff5100);
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    padding: 24px;
    background: rgb(5 5 5 / 0.72);
    backdrop-filter: blur(6px);
    font-family: var(--sans);
    color: var(--kd-ink);
  }

  .card {
    position: relative;
    box-sizing: border-box;
    width: 520px;
    max-width: 100%;
    max-height: min(760px, calc(100dvh - 48px));
    display: flex;
    flex-direction: column;
    padding: 40px;
    border: 1px solid var(--kd-line);
    border-radius: 24px;
    background: var(--kd-card);
    box-shadow: 0 40px 120px rgb(0 0 0 / 0.65);
  }

  header {
    flex: none;
  }

  h1 {
    margin: 0 0 10px;
    padding-right: 52px;
    font-size: 38px;
    font-weight: 500;
    line-height: 1.02;
    letter-spacing: -0.045em;
  }

  .lead {
    margin: 0 0 28px;
    max-width: 400px;
    color: var(--kd-soft);
    font-size: 16px;
    line-height: 1.45;
  }

  button {
    font: inherit;
  }

  .round {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--kd-chip);
    color: var(--kd-soft);
    cursor: pointer;
  }

  .x {
    position: absolute;
    top: 22px;
    right: 22px;
  }

  .back {
    margin-bottom: 16px;
  }

  .scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--kd-chip) transparent;
  }

  .scroll.fade {
    mask-image: linear-gradient(to bottom, #000 calc(100% - 44px), transparent);
  }

  .scroll:focus-visible {
    outline: 2px solid var(--kd-accent);
    outline-offset: 4px;
    border-radius: 12px;
  }

  .drop {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    height: 216px;
    border: 1px solid var(--kd-line);
    border-radius: 18px;
    background: var(--kd-well);
    text-align: center;
  }

  .drop.on {
    border-color: var(--kd-accent);
    background: #241208;
  }

  .drop b {
    font-size: 18px;
    letter-spacing: -0.02em;
  }

  .small {
    color: var(--kd-faint);
    font-size: 13px;
  }

  .grey {
    height: 42px;
    padding: 0 20px;
    border: 0;
    border-radius: 26px;
    background: #2a2a2a;
    color: var(--kd-ink);
    font-size: 15px;
    font-weight: 500;
    cursor: pointer;
  }

  .more {
    display: flex;
    justify-content: space-between;
    margin-top: 22px;
  }

  .more.dim {
    opacity: 0.3;
  }

  .more button,
  .file {
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--kd-soft);
    font-size: 14px;
    cursor: pointer;
  }

  .rows {
    display: grid;
    border-top: 1px solid var(--kd-row);
  }

  .rows.crowded {
    border-top: 0;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 16px 0;
    border-top: 1px solid var(--kd-row);
  }

  .row:first-child {
    border-top: 0;
  }

  .row p {
    flex: 1;
    min-width: 0;
    margin: 0;
  }

  b {
    display: block;
    font-size: 17px;
    font-weight: 500;
    letter-spacing: -0.02em;
  }

  small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--kd-code);
    font-family: var(--mono);
    font-size: 13px;
  }

  .tick {
    display: grid;
    flex: none;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1.5px solid #3a3a3a;
    border-radius: 50%;
    background: transparent;
    color: #fff;
    cursor: pointer;
  }

  .tick.on {
    border-color: var(--kd-accent);
    background: var(--kd-accent);
  }

  .fold {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    margin-top: 10px;
    padding: 16px 18px;
    border: 0;
    border-radius: 16px;
    background: var(--kd-fold);
    color: inherit;
    text-align: left;
    cursor: pointer;
  }

  .fold.open {
    display: block;
    cursor: default;
  }

  .fold-head {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }

  .fold p {
    flex: 1;
    margin: 0;
  }

  .fold b {
    font-size: 15px;
  }

  .fold span {
    display: block;
    color: #9a968e;
    font-size: 14px;
    line-height: 1.35;
  }

  .chev {
    flex: none;
    color: var(--kd-faint);
  }

  .chev.up {
    transform: rotate(180deg);
  }

  .row.inner {
    margin-top: 14px;
    padding: 14px 0 0;
    border-top: 1px solid #303030;
  }

  .sw {
    position: relative;
    flex: none;
    width: 42px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: 12px;
    background: #3a3a3a;
    cursor: pointer;
  }

  .sw::after {
    content: '';
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #c9c5bd;
    transition: transform 120ms;
  }

  .sw.on {
    background: var(--kd-accent);
  }

  .sw.on::after {
    background: #fff;
    transform: translateX(18px);
  }

  .need {
    display: block;
    padding: 2px 0 18px;
  }

  .need span {
    display: block;
    margin-top: 4px;
    color: #9a968e;
    font-size: 14px;
  }

  .need input,
  .find {
    box-sizing: border-box;
    width: 100%;
    height: 50px;
    margin-top: 10px;
    padding: 0 16px;
    border: 1px solid #3a3a3a;
    border-radius: 14px;
    background: var(--kd-well);
    color: var(--kd-ink);
    font: inherit;
    font-size: 15px;
  }

  .find {
    height: 42px;
    margin: 0 0 14px;
  }

  .note {
    margin: 0 0 16px;
    color: var(--kd-soft);
    font-size: 14px;
  }

  blockquote {
    margin: 0 0 22px;
    padding: 16px 18px;
    border-radius: 16px;
    background: var(--kd-fold);
    color: var(--kd-ink);
    font-size: 14px;
    line-height: 1.5;
    user-select: all;
  }

  footer {
    flex: none;
    padding-top: 4px;
  }

  .btn {
    height: 52px;
    padding: 0 26px;
    border: 0;
    border-radius: 26px;
    background: var(--kd-accent);
    color: #fff;
    font-size: 17px;
    font-weight: 500;
    letter-spacing: -0.02em;
    cursor: pointer;
  }

  .btn.wide {
    width: 100%;
    margin-top: 26px;
  }

  .btn.off {
    background: #2a2a2a;
    color: #77736b;
    cursor: default;
  }

  .file {
    display: block;
    margin: 18px auto 0;
    color: var(--kd-faint);
  }

  .spin {
    display: flex;
    min-height: 120px;
    flex-direction: column;
    justify-content: center;
  }

  .bar {
    height: 6px;
    overflow: hidden;
    border-radius: 3px;
    background: #2a2a2a;
  }

  .bar i {
    display: block;
    width: 38%;
    height: 100%;
    background: var(--kd-accent);
    animation: slide 1.4s ease-in-out infinite;
  }

  @keyframes slide {
    from {
      transform: translateX(-100%);
    }

    to {
      transform: translateX(270%);
    }
  }

  @media (max-width: 600px) {
    .scrim {
      padding: 0;
      place-items: end stretch;
      background: #050505;
      backdrop-filter: none;
    }

    .card {
      width: 100%;
      max-height: calc(100dvh - 24px);
      padding: 34px 22px 30px;
      border-radius: 28px 28px 0 0;
    }

    h1 {
      font-size: 34px;
    }

    .round {
      width: 44px;
      height: 44px;
    }

    .x {
      top: 16px;
      right: 16px;
    }

    .more button {
      min-height: 44px;
    }

    .need input,
    .find {
      font-size: 16px;
    }

    .find {
      height: 44px;
    }
  }
</style>
