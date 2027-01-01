<script lang="ts">
  import { paintValue } from './css-value';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import { DiffAction, Kind, type DiffRow } from '@feega/live-edit/import-kinds';
  import { untrack } from 'svelte';
  import { Proposal } from '@feega/figma-components/match';
  import type { Snippet } from 'svelte';
  import { FigmaStep, keyOf, type FigmaView, type OpenTarget, type PickEdit } from '../host/figma-view';
  import FigmaComponents from './FigmaComponents.svelte';
  import FigmaScreens from './FigmaScreens.svelte';
  import { OPEN_BOARD_LABEL, OPEN_PAGE_LABEL, appliedScreensLabel } from './figma-screens-copy';
  import { ScreenMode } from '@feega/figma-components/page-plan';
  import { CARD_SHARE, sketch } from './sketch';
  import { TOKENS_LABEL, applyComponentsLabel, appliedComponentsLabel, questionsLeft, stripLabel } from './figma-components-copy';
  import { titleOf } from './figma-titles';
  import { newStylesOf } from './design-question';
  import FigmaMade from './FigmaMade.svelte';
  import { ImportSource, SOURCE_HINT, SOURCE_LABEL, importSources } from './import-sources';
  import { ACTION_LABEL, FLOW_STEPS, appliedLabel, applyLabel, changing, connectLabel, connectedLabel, flowStepOf, groupsOf, keysOf, unchangedLabel, unchangedOf } from './figma-import-copy';

  type Props = { start?: ImportSource | null; view: FigmaView | null; onsignin: () => void; onconnect: () => void; ondiff: (file: string) => void; onpaste: (html: string) => void; onfile: (base64: string) => void; onpictures: (files: { name: string; base64: string }[]) => void; onapply: (keys: string[]) => void; onpick: (id: string, edit: PickEdit) => void; onrecheck: () => void; onclose: () => void; onplace: (name: string) => void; onopen: (target: OpenTarget) => void; onundo: () => void; withPenpot?: boolean; penpotFlow?: Snippet; pencilFlow?: Snippet; onfeego?: (file: string) => void; onsource?: (source: ImportSource) => void };

  let { view, onsignin, onconnect, ondiff, onpaste, onfile, onpictures, onapply, onpick, onrecheck, onclose, onplace, onopen, onundo, withPenpot = false, penpotFlow, pencilFlow, onfeego, onsource, start = null }: Props = $props();

  const POLL_MS = 3000;
  const SWATCHES_SHOWN = 12;
  const SKELETONS = [0, 1, 2, 3, 4, 5, 6, 7];

  const sources = importSources(withPenpot);
  let source = $state<ImportSource | null>(sources.length === 1 ? sources[0] : start);

  $effect(() => {
    start === ImportSource.Penpot && untrack(() => onsource?.(ImportSource.Penpot));
  });
  let file = $state('');
  let chosen = $state<string[]>([]);
  let answered = $state(false);
  let waiting = $state(false);
  let loading = $state(false);
  let showSame = $state(false);
  let tokensOpen = $state(false);
  let components = $state<{ showQuestion: () => void } | undefined>();

  const rows = $derived(view?.rows ?? []);
  const groups = $derived(groupsOf(rows));
  const same = $derived(unchangedOf(rows));
  const selectable = $derived(changing(rows));
  const flowStep = $derived(view ? flowStepOf(view.step) : 1);
  const allChosen = $derived(selectable.length > 0 && chosen.length === selectable.length);

  const parts = $derived(view?.components);
  const shownParts = $derived(parts && !parts.unsupported && !parts.error ? parts.rows : []);
  const kept = $derived(shownParts.filter((row) => row.action !== Proposal.Skip).length);
  const questions = $derived(shownParts.filter((row) => row.action === Proposal.Link && !row.confirmed).reduce((sum, row) => sum + row.mapping.filter((map) => map.uncertain).length, 0));
  const screens = $derived(parts?.screens ?? []);
  const madeScreens = $derived([...(view?.applied?.pages ?? []).map((one) => ({ name: one.name, previews: one.previews, where: one.route })), ...(view?.applied?.boards ?? []).map((one) => ({ name: one.name, previews: one.previews, where: 'board' }))]);
  const screensKept = $derived(screens.filter((row) => row.mode !== ScreenMode.Skip).length);
  const empty = $derived(!rows.length && !shownParts.length && !screens.length);
  const swatches = $derived([...new Set(rows.filter((row) => row.kind === Kind.Color && row.figma).map((row) => row.figma!))].slice(0, SWATCHES_SHOWN));
  const typeface = $derived(rows.find((row) => row.kind === Kind.Font)?.figma);
  const radii = $derived([...new Set(rows.filter((row) => row.kind === Kind.Radius).map((row) => row.figma))]);
  const readKey = $derived(view?.stamp ?? rows);

  $effect(() => {
    readKey;
    chosen = keysOf(untrack(() => rows));
    loading = false;
    showSame = false;
    answered = false;
  });

  $effect(() => {
    if (view?.step === FigmaStep.Connected) {
      waiting = false;
    }
    if (!waiting) {
      return;
    }
    const timer = setInterval(onrecheck, POLL_MS);
    return () => clearInterval(timer);
  });

  const fresh = $derived(newStylesOf(rows));
  const useMine = () => ((chosen = chosen.filter((key) => !fresh?.keys.includes(key))), (answered = true));
  const addThese = () => ((chosen = [...new Set([...chosen, ...(fresh?.keys ?? [])])]), (answered = true));

  const toggleAll = () => (chosen = allChosen ? [] : keysOf(rows));

  function toggle(row: DiffRow) {
    const key = keyOf(row);
    chosen = chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key];
  }

  function connect() {
    waiting = true;
    onconnect();
  }

  function pickSource(option: ImportSource) {
    source = option;
    onsource?.(option);
  }

  function read() {
    loading = true;
    ondiff(file);
  }

  const FIGMA_COPY_MARK = '(figma)';
  const takesPaste = $derived((source === null || source === ImportSource.Figma) && view?.step !== FigmaStep.Diff && view?.step !== FigmaStep.Applied && !loading);

  function paste(event: ClipboardEvent) {
    const html = event.clipboardData?.getData('text/html') ?? '';
    if (!takesPaste || !html.includes(FIGMA_COPY_MARK)) {
      return;
    }
    event.preventDefault();
    source = ImportSource.Figma;
    loading = true;
    onpaste(html);
  }

  const FIG_FILE = /\.fig$/i;
  const CHUNK = 0x8000;

  const base64Of = (bytes: Uint8Array) => btoa(Array.from({ length: Math.ceil(bytes.length / CHUNK) }, (_, at) => String.fromCharCode(...bytes.subarray(at * CHUNK, (at + 1) * CHUNK))).join(''));

  const bytesOf = (blob: Blob) =>
    new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });

  const PICTURE_FILE = /\.(png|jpe?g|gif|webp)$/i;
  const takesDrop = $derived((source === null || source === ImportSource.Figma) && view?.step !== FigmaStep.Applied && !loading);

  async function drop(event: DragEvent) {
    event.preventDefault();
    const files = [...(event.dataTransfer?.files ?? [])];
    const figFile = files.find((one) => FIG_FILE.test(one.name));
    if (!takesDrop) {
      return;
    }
    if (figFile && takesPaste) {
      source = ImportSource.Figma;
      loading = true;
      onfile(base64Of(new Uint8Array(await bytesOf(figFile))));
      return;
    }
    const pictures = files.filter((one) => PICTURE_FILE.test(one.name));
    if (pictures.length) {
      onpictures(await Promise.all(pictures.map(async (one) => ({ name: one.name, base64: base64Of(new Uint8Array(await bytesOf(one))) }))));
    }
  }

  const isColour = (row: DiffRow) => row.kind === Kind.Color;
</script>

{#snippet value(row: DiffRow, text: string | null)}
  {#if text === null}<span class="none">none</span>{:else}<span class="val" title={text}>{#if isColour(row)}<i class="swatch" style:background={paintValue(text)}></i>{/if}<span>{text}</span></span>{/if}
{/snippet}

{#snippet line(row: DiffRow)}
  <label class="row" class:same={row.action === DiffAction.Skip} data-action={row.action} data-testid="figma-row">
    <input type="checkbox" aria-label={`Select ${row.name}`} checked={chosen.includes(keyOf(row))} disabled={row.action === DiffAction.Skip} onchange={() => toggle(row)} />
    <span class="name" title={row.mode ? `${row.name} (${row.mode})` : row.name}><span class="text">{row.name}</span>{#if row.mode}<em class="tag">{row.mode}</em>{/if}</span>
    {@render value(row, row.figma)}
    {@render value(row, row.code)}
    <span class="pill {row.action}">{ACTION_LABEL[row.action]}</span>
  </label>
{/snippet}

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} onpaste={paste} ondragover={(event) => event.preventDefault()} ondrop={drop} />

<div class="view" role="dialog" aria-modal="true" aria-label="Import from Figma" data-testid="figma-import">
  <div class="panel" class:wide={!!parts} data-step={view?.step ?? 'loading'}>
    <header>
      <h1 class="title" data-testid="figma-title">{titleOf(source, view, loading, { screens: screens.length, components: parts?.rows.length ?? 0 })}</h1>
      {#if source && source !== ImportSource.Pencil && view?.step !== FigmaStep.Applied}<ol class="steps" data-testid="figma-steps">
        {#each FLOW_STEPS as label, i (label)}<li class:on={flowStep === i + 1} class:done={flowStep > i + 1}>{label}</li>{/each}
      </ol>{/if}
      <button type="button" class="close" aria-label="Close" data-testid="figma-close" onclick={onclose}>Close</button>
    </header>

    <div class="body">
      {#if source === null}
        <div class="stage-wrap">
          <div class="choice" data-testid="import-source">
            <div class="sources">
              {#each sources as option (option)}
                <button type="button" class="source" data-testid={`import-source-${option}`} onclick={() => pickSource(option)}>
                  <span class="label">{SOURCE_LABEL[option]}</span>
                  <span class="muted">{SOURCE_HINT[option]}</span>
                </button>
              {/each}
            </div>
            <p class="muted affiliation" data-testid="import-affiliation">Feega is not affiliated with Figma, Penpot or Pencil.</p>
          </div>
        </div>
      {:else if source === ImportSource.Pencil}
        {@render pencilFlow?.()}
      {:else if source === ImportSource.Penpot && view?.step !== FigmaStep.Diff && view?.step !== FigmaStep.Applied}
        {@render penpotFlow?.()}
      {:else if view === null}
        <div class="stage-wrap">
          <section class="stage-card">
            <p class="muted">Checking your Feega account</p>
          </section>
        </div>
      {:else if view.step === FigmaStep.SignedOut}
        <div class="stage-wrap">
          <section class="stage-card">
            <p class="lead">Sign in to Feega to import tokens.</p>
            <p class="muted">The rest of the app works without an account.</p>
            <button type="button" class="primary" data-testid="figma-signin" onclick={onsignin}>Sign in</button>
          </section>
          {#if takesPaste}
            <p class="paste" data-testid="figma-paste">Or paste screens copied in Figma, or drop a .fig file or its pictures here.</p>
          {/if}
          {#if view?.error}<p class="error centered" data-testid="figma-error">{view.error}</p>{/if}
        </div>
      {:else if view.step === FigmaStep.Disconnected}
        <div class="stage-wrap">
          <section class="stage-card">
            {#if view.canManage}
              <p class="lead">One Figma connection serves the whole team.</p>
              <p class="muted">You approve access in Figma once. Nobody pastes a token.</p>
              <button type="button" class="primary" data-testid="figma-connect" onclick={connect}>{waiting ? 'Waiting for Figma' : connectLabel(view.team)}</button>
            {:else}
              <p class="lead">Figma is not connected{view.team ? ` for ${view.team}` : ''}.</p>
              <p class="muted">Ask an owner, admin or developer to connect it.</p>
            {/if}
          </section>
          {#if takesPaste}
            <p class="paste" data-testid="figma-paste">Or paste screens copied in Figma, or drop a .fig file or its pictures here.</p>
          {/if}
          {#if view?.error}<p class="error centered" data-testid="figma-error">{view.error}</p>{/if}
        </div>
      {:else if view.step === FigmaStep.Connected}
        <div class="stage-wrap">
          {#if loading}
            <div class="reading" data-testid="figma-reading" aria-live="polite">
              {#each SKELETONS as n (n)}<span class="ghost-card" style:animation-delay={`${n * 120}ms`}></span>{/each}
            </div>
          {:else}
            <section class="stage-card">
              <p class="status" data-testid="figma-connected"><i class="dot"></i>{connectedLabel(view.connectedBy)}{view.team ? ` for ${view.team}` : ''}</p>
              <form class="hero" onsubmit={(e) => { e.preventDefault(); onfeego ? onfeego(file) : read(); }}>
                <input id="figma-file" type="text" placeholder="https://www.figma.com/design/…" aria-label="Figma file link" data-testid="figma-file" bind:value={file} />
                {#if onfeego}
                  <button type="submit" class="primary" data-testid="figma-feego" disabled={!file.trim()}>Hand to your agent</button>
                  <button type="button" class="manual" data-testid="figma-read" disabled={!file.trim()} onclick={read}>Review it myself</button>
                {:else}
                  <button type="submit" class="primary" data-testid="figma-read" disabled={!file.trim()}>Read my file</button>
                {/if}
              </form>
            </section>
          {/if}
          {#if takesPaste}
            <p class="paste" data-testid="figma-paste">Or paste screens copied in Figma, or drop a .fig file or its pictures here.</p>
          {/if}
          {#if view?.error}<p class="error centered" data-testid="figma-error">{view.error}</p>{/if}
        </div>
      {:else if view.step === FigmaStep.Diff}
        {#if view.note}<p class="note" data-testid="figma-note">{view.note}</p>{/if}
        {#if empty}
          <p class="muted">{parts ? 'No tokens or components found in that file.' : 'No tokens found in that file.'}</p>
        {/if}
        {#if rows.length && parts}
          <button type="button" class="strip" aria-expanded={tokensOpen} data-testid="figma-tokens-strip" onclick={() => (tokensOpen = !tokensOpen)}>
            <span class="label">{TOKENS_LABEL} {rows.length}</span>
            <span class="swatches">{#each swatches as colour (colour)}<i class="swatch" style:background={paintValue(colour)}></i>{/each}</span>
            {#if typeface}<span class="type" style:font-family={typeface}>Aa <em>{typeface}</em></span>{/if}
            {#if radii.length}<span class="radii">{#each radii as radius (radius)}<i class="corner" style:border-top-left-radius={radius}></i>{/each}</span>{/if}
            <span class="count">{stripLabel(rows)}</span>
            <ChevronDown size={14} />
          </button>
        {/if}
        {#if rows.length}
          {#if !parts || tokensOpen}
          {#if fresh && !answered}
            <div class="ask" data-testid="new-styles-ask">
              <p>{fresh.keys.length} new colours and styles. Use your closest ones, or add these?</p>
              <button type="button" data-testid="new-styles-mine" onclick={useMine}>use my closest</button>
              <button type="button" class="primary" data-testid="new-styles-add" onclick={addThese}>add these</button>
            </div>
          {/if}
          <div class="table" data-testid="figma-diff">
            <div class="row head">
              <input type="checkbox" aria-label="Select all" data-testid="figma-all" checked={allChosen} disabled={!selectable.length} onchange={toggleAll} />
              <span>Token</span><span>{SOURCE_LABEL[source ?? ImportSource.Figma]}</span><span>Code</span><span class="action">Action</span>
            </div>
            {#each groups as group (group.title)}
              <h4 data-testid="figma-group">{group.title} <span>{group.rows.length}</span></h4>
              {#each group.rows as row (keyOf(row))}{@render line(row)}{/each}
            {/each}
            {#if same.length}
              <button type="button" class="more" aria-expanded={showSame} data-testid="figma-same" onclick={() => (showSame = !showSame)}>{unchangedLabel(same.length)}</button>
              {#if showSame}{#each same as row (keyOf(row))}{@render line(row)}{/each}{/if}
            {/if}
          </div>
          {/if}
        {/if}
        {#if screens.length}<FigmaScreens {screens} {onpick} />{/if}
        {#if parts}
          {#if parts.unsupported}
            <p class="note" data-testid="figma-unsupported">{parts.unsupported}</p>
          {:else if parts.error}
            <p class="error" data-testid="figma-components-error">{parts.error}</p>
          {:else if shownParts.length}
            <FigmaComponents bind:this={components} data={parts} {onpick} />
          {:else}
            <p class="muted">No components in that file.</p>
          {/if}
        {/if}
      {:else if view.step === FigmaStep.Applied && view.applied}
        <p class="lead sr" data-testid="figma-applied">{view.applied.components ? appliedComponentsLabel(view.applied.components) : appliedLabel(view.applied.count)}</p>
        {#if madeScreens.length}<FigmaMade made={madeScreens} />{/if}
        {#if view.applied.arrived?.length}
          <div class="arrived" data-testid="figma-arrived">
            {#each view.applied.arrived as made (made.id)}
              <figure><span class="sketch" use:sketch={{ css: made.css, html: made.shown[0]?.html ?? '', share: CARD_SHARE }}></span><figcaption>{made.name}</figcaption></figure>
            {/each}
          </div>
        {/if}
        <ul class="where" data-testid="figma-where">
          {#if view.applied.count}<li><b>Tokens</b>{appliedLabel(view.applied.count)}, in {view.applied.created ? `a new file, ${view.applied.created}` : 'your styles'}</li>{/if}
          {#if parts && parts.images.saved}<li><b>Images</b>Saved to {parts.images.folder}</li>{/if}
        </ul>
        {#if view.applied.pages?.length || view.applied.boards?.length}<p class="lead sr" data-testid="figma-screens-made">{appliedScreensLabel(view.applied.pages ?? [], view.applied.boards?.length ?? 0)}</p>{/if}
        {#each view.applied.skipped as miss (miss.name + (miss.mode ?? ''))}<p class="note">{miss.name}: {miss.reason}</p>{/each}
      {/if}

      {#if view?.step !== FigmaStep.SignedOut && view?.step !== FigmaStep.Disconnected && view?.step !== FigmaStep.Connected}
        {#if takesPaste}
          <p class="paste" data-testid="figma-paste">Or paste screens copied in Figma, or drop a .fig file or its pictures here.</p>
        {/if}

        {#if view?.error}<p class="error" data-testid="figma-error">{view.error}</p>{/if}
      {/if}
    </div>

    {#if view?.step === FigmaStep.Diff && !empty}
      <footer>
        <button type="button" class="ghost" data-testid="figma-cancel" onclick={onclose}>Cancel</button>
        {#if questions}
          <button type="button" class="primary" data-testid="figma-questions" onclick={() => components?.showQuestion()}>{questionsLeft(questions)}</button>
        {:else}
          <button type="button" class="primary" data-testid="figma-apply" disabled={!chosen.length && !kept && !screensKept} onclick={() => onapply(chosen)}>{parts ? applyComponentsLabel(chosen.length, kept, screensKept) : applyLabel(chosen.length)}</button>
        {/if}
      </footer>
    {:else if view?.step === FigmaStep.Applied}
      <footer>
        <button type="button" class="ghost" data-testid="figma-undo" onclick={() => (onundo(), onclose())}>Undo</button>
        <button type="button" class="ghost" data-testid="figma-done" onclick={onclose}>Done</button>
        {#if view.applied?.pages?.length}<button type="button" class="primary" data-testid="figma-open-page" onclick={() => (onopen({ route: view!.applied!.pages![0].route }), onclose())}>{OPEN_PAGE_LABEL}</button>{:else if view.applied?.boards?.length}<button type="button" class="primary" data-testid="figma-open-board" onclick={() => (onopen({ board: view!.applied!.boards![0].id }), onclose())}>{OPEN_BOARD_LABEL}</button>{/if}
        {#if view.applied?.arrived?.length}<button type="button" class={madeScreens.length ? 'ghost' : 'primary'} data-testid="figma-place" onclick={() => (onplace(view!.applied!.arrived![0].name), onclose())}>Put one on the page</button>{/if}
      </footer>
    {/if}
  </div>
</div>

<style>
  .view {
    position: fixed;
    inset: 0;
    z-index: 101;
    display: flex;
    justify-content: center;
    overflow-y: auto;
    background: var(--sh-bg, var(--ui-panel));
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .panel {
    position: relative;
    display: flex;
    flex-direction: column;
    width: min(1360px, 100%);
    min-height: 100%;
    padding: 0 var(--ui-space-8, 32px);
    box-sizing: border-box;
  }

  .panel header {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--ui-space-4);
    padding: 56px 0 var(--ui-space-6);
  }

  .title {
    margin: 0;
    color: var(--ui-text);
    font-size: clamp(30px, 3.2vw, 44px);
    font-weight: 600;
    letter-spacing: -0.04em;
    line-height: 1.08;
    text-align: center;
    text-transform: lowercase;
  }

  .steps {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    padding: 4px;
    list-style: none;
    counter-reset: step;
    border-radius: var(--ui-radius-full);
    background: var(--sh-card, var(--ui-input));
    border: 1px solid var(--ui-divider);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .steps li {
    display: flex;
    align-items: center;
    gap: 6px;
    counter-increment: step;
    padding: 5px 12px 5px 6px;
    border-radius: var(--ui-radius-full);
    font-weight: 500;
  }

  .steps li::before {
    content: counter(step);
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: var(--ui-radius-full);
    background: var(--sh-hover, color-mix(in srgb, var(--ui-text) 10%, transparent));
    color: var(--ui-text-2);
    font-size: 10px;
    font-weight: 600;
  }

  .steps li.on {
    background: var(--sh-raised, color-mix(in srgb, var(--ui-text) 8%, transparent));
    color: var(--ui-text);
    font-weight: 600;
  }

  .steps li.on::before {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .steps li.done {
    color: var(--ui-text);
  }

  .steps li.done::before {
    background: rgb(48 209 88 / 0.2);
    color: #30d158;
  }

  .close {
    position: absolute;
    top: 20px;
    right: var(--ui-space-8, 32px);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 32px;
    padding: 0 14px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-full);
    background: var(--sh-card, transparent);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 500;
    cursor: pointer;
  }

  .close:hover {
    background: var(--sh-hover, var(--ui-input));
    color: var(--ui-text);
  }

  .body {
    display: flex;
    flex-direction: column;
    flex: 1;
    gap: var(--ui-space-3);
    min-height: 0;
    padding: var(--ui-space-2) 0 var(--ui-space-8);
  }

  .stage-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--ui-space-4);
    width: 100%;
    margin: auto 0;
    padding-bottom: 48px;
  }

  .stage-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--ui-space-3);
    width: min(540px, 100%);
    padding: 36px 32px;
    box-sizing: border-box;
    border: 1px solid var(--ui-divider);
    border-radius: var(--sh-r-card, 18px);
    background: var(--sh-panel, var(--ui-panel));
    box-shadow: var(--sh-shadow, 0 20px 60px rgb(0 0 0 / 0.35));
    text-align: center;
  }

  .stage-card .lead {
    font-size: 16px;
    font-weight: 600;
    color: var(--ui-text);
  }

  .stage-card .muted {
    max-width: 40ch;
    color: var(--ui-text-2);
    font-size: 13px;
    line-height: 1.5;
  }

  .stage-card .primary {
    align-self: center;
    height: 40px;
    margin-top: var(--ui-space-2);
    padding: 0 24px;
    border-radius: var(--ui-radius-full);
    font-size: 13px;
  }

  .stage-card .primary:hover:not(:disabled) {
    filter: brightness(1.08);
  }

  .manual {
    align-self: center;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .manual:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .choice {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--ui-space-4);
    width: min(640px, 100%);
  }

  .affiliation {
    font-size: var(--ui-text-xs);
    text-align: center;
  }

  .paste {
    align-self: center;
    width: min(540px, 100%);
    padding: 16px 20px;
    box-sizing: border-box;
    border: 1px dashed var(--ui-line-strong);
    border-radius: var(--sh-r-row, 14px);
    background: color-mix(in srgb, var(--sh-card, var(--ui-input)) 55%, transparent);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    line-height: 1.45;
    text-align: center;
  }

  .sources {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: var(--ui-space-4);
    width: 100%;
  }

  .source {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--ui-space-2);
    padding: 40px var(--ui-space-5);
    border: 1px solid var(--ui-divider);
    border-radius: var(--sh-r-card, 18px);
    background: var(--sh-panel, var(--ui-input));
    color: var(--ui-text);
    font: inherit;
    text-align: center;
    cursor: pointer;
  }

  .source:hover,
  .source:focus-visible {
    background: var(--sh-card, var(--ui-input));
    box-shadow: 0 0 0 2px var(--ui-accent);
    outline: none;
  }

  .source .label {
    font-size: 22px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  .hero {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    width: 100%;
    margin-top: var(--ui-space-2);
  }

  .hero input[type='text'] {
    flex: none;
    height: 46px;
    padding: 0 18px;
    border-radius: var(--ui-radius-full);
    background: var(--sh-card, var(--ui-input));
    font-size: 13px;
  }

  .hero .primary {
    align-self: stretch;
    width: 100%;
    height: 44px;
    margin-top: 0;
    border-radius: var(--ui-radius-full);
    font-size: 13px;
  }

  .where {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    align-self: center;
    width: min(760px, 100%);
    margin: var(--ui-space-5) 0 0;
    padding: 0;
    list-style: none;
  }

  .where li {
    display: flex;
    gap: var(--ui-space-4);
  }

  .where b {
    flex: none;
    width: 110px;
    color: var(--ui-text-2);
    font-weight: 600;
  }

  footer {
    position: sticky;
    bottom: 0;
    display: flex;
    justify-content: center;
    gap: var(--ui-space-2);
    padding: var(--ui-space-4) 0;
    background: var(--sh-bg, var(--ui-panel));
    border-top: 1px solid var(--ui-divider);
  }

  .strip {
    display: flex;
    align-items: center;
    gap: var(--ui-space-4);
    width: 100%;
    padding: var(--ui-space-3) var(--ui-space-4);
    border: 0;
    border-radius: var(--ui-radius-md, 10px);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .strip .label {
    font-weight: 600;
  }

  .ask {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 12px;
    padding: 10px 14px;
    border-radius: var(--ui-radius-md, 14px);
    background: var(--sh-card, #1c1c1c);
  }

  .ask p {
    flex: 1;
    margin: 0;
  }

  .strip .swatches {
    display: flex;
  }

  .strip .swatches .swatch {
    width: 16px;
    height: 16px;
    margin-left: -4px;
    border-radius: var(--ui-radius-full);
    box-shadow: 0 0 0 2px var(--ui-input);
  }

  .strip .type {
    font-size: var(--ui-text-md, 14px);
    font-weight: 600;
  }

  .strip .type em {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-style: normal;
    font-weight: 400;
  }

  .strip .radii {
    display: flex;
    gap: var(--ui-space-2);
  }

  .strip .corner {
    width: 18px;
    height: 18px;
    border-top: 2px solid var(--ui-text-2);
    border-left: 2px solid var(--ui-text-2);
  }

  .strip .count {
    margin-left: auto;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .strip[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }

  p {
    margin: 0;
    line-height: 1.45;
  }

  .lead {
    font-size: var(--ui-text-md, 14px);
    font-weight: 500;
  }

  .muted {
    color: var(--ui-text-2);
  }

  .note {
    padding: 8px 10px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
  }

  .error {
    color: #e5484d;
  }

  .error.centered {
    width: min(540px, 100%);
    text-align: center;
  }

  .status {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 12px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-full);
    background: var(--sh-card, var(--ui-input));
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 500;
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: var(--ui-radius-full);
    background: #30d158;
  }

  form {
    display: flex;
    gap: var(--ui-space-2);
  }

  input[type='text'] {
    flex: 1;
    min-width: 0;
    height: 32px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  button.primary,
  button.ghost {
    align-self: flex-start;
    height: 32px;
    padding: 0 14px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  button.primary {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  button.ghost {
    background: none;
    color: var(--ui-text-2);
  }

  footer button.primary,
  footer button.ghost {
    align-self: auto;
  }

  button.primary:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .table {
    display: flex;
    flex-direction: column;
  }

  .row {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr) 124px 124px 58px;
    align-items: center;
    gap: var(--ui-space-3);
    min-height: 32px;
    padding: 0 var(--ui-space-2);
    border-radius: var(--ui-radius-sm);
    cursor: pointer;
  }

  .row:not(.head):hover {
    background: var(--ui-input);
  }

  .row.head {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--sh-bg, var(--ui-panel));
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    cursor: default;
  }

  .row.head .action {
    justify-self: end;
  }

  .row.same {
    opacity: 0.55;
    cursor: default;
  }

  h4 {
    margin: var(--ui-space-3) 0 2px;
    padding: 0 var(--ui-space-2);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  h4 span {
    font-weight: 400;
  }

  .name {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-family: var(--ui-mono, monospace);
    font-size: 12px;
  }

  .name .text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag {
    flex: none;
    padding: 0 6px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-family: inherit;
    font-size: 10px;
    font-style: normal;
  }

  .row:hover .tag {
    background: var(--ui-panel);
  }

  .val {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-family: var(--ui-mono, monospace);
    font-size: 11px;
  }

  .val span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .none {
    color: var(--ui-text-2);
    font-size: 11px;
  }

  .swatch {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: var(--ui-radius-xs);
    box-shadow: inset 0 0 0 1px rgb(127 127 127 / 0.45);
  }

  .pill {
    justify-self: end;
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .pill.add {
    background: rgb(48 209 88 / 0.16);
    color: #30d158;
  }

  .pill.update {
    background: rgb(255 159 10 / 0.16);
    color: #ff9f0a;
  }

  .more {
    align-self: flex-start;
    margin: var(--ui-space-3) 0 0;
    padding: 4px var(--ui-space-2);
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .more:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .reading {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: var(--ui-space-4);
    width: 100%;
  }

  .ghost-card {
    height: 300px;
    border-radius: var(--ui-radius-md, 10px);
    background: rgb(255 255 255 / 0.07);
    animation: breathe 1.2s ease-in-out infinite alternate;
  }

  @keyframes breathe {
    from {
      opacity: 0.35;
    }
    to {
      opacity: 1;
    }
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .arrived {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: var(--ui-space-4);
  }

  .arrived figure {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    margin: 0;
  }

  .arrived .sketch {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 190px;
    overflow: hidden;
    border-radius: var(--ui-radius-md, 10px);
    background: #17181b;
  }

  .arrived figcaption {
    font-weight: 600;
  }

  @media (max-width: 640px) {
    .panel {
      padding: 0 var(--ui-space-4);
    }

    .panel header {
      padding-top: 64px;
    }

    .steps {
      display: none;
    }

    .close {
      right: var(--ui-space-4);
    }

    .stage-card {
      padding: 24px 20px;
    }
  }
</style>
