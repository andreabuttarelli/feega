<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ChangesStage from './ChangesStage.svelte';
  import EmptyState from './EmptyState.svelte';
  import { byLine, sectionsOf } from './changes-log';
  import { checkpoints } from './checkpoints.svelte';
  import { git as repo } from './git-state.svelte';
  import { toHost } from './host';
  import { visual } from './visual-state.svelte';
  import { GitState, ToHost, type ChangeEntryRow } from '../messages';

  const NARROW_PX = 640;
  const REFRESH_MS = 3000;
  const THUMBS_ASKED = 12;
  const PNG_PREFIX = 'data:image/png;base64,';
  const TODAY = 'today';

  let { git, edits }: { git?: Snippet; edits?: Snippet } = $props();

  let width = $state(0);
  let picked = $state<string | null>(null);
  let codeOf = $state<string | null>(null);

  const narrow = $derived(width > 0 && width < NARROW_PX);
  const sections = $derived(sectionsOf(checkpoints.list, checkpoints.entries));
  const current = $derived(checkpoints.entries.find((one) => one.id === picked) ?? null);
  const showStage = $derived(current !== null);
  const showList = $derived(!narrow || !showStage);
  const uncommitted = $derived(repo.view?.state === GitState.Ready && repo.view.feega.length + repo.view.others.length > 0);

  const ask = (entry: ChangeEntryRow) => entry.shotIds.slice(0, 1).forEach((id) => visual.shots[id] === undefined && toHost({ kind: ToHost.VisualGet, change: id }));

  const pairOf = (entry: ChangeEntryRow) => {
    const id = entry.shotIds[0];

    return id === undefined ? null : visual.shots[id];
  };

  const thumbOf = (entry: ChangeEntryRow) => {
    const after = pairOf(entry)?.after;

    return after ? `${PNG_PREFIX}${after}` : null;
  };

  const whenOf = (at: number) => {
    const day = new Date(at);
    const time = day.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const same = day.toDateString() === new Date().toDateString();

    return same ? `${TODAY}, ${time}` : `${day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`;
  };

  function open(entry: ChangeEntryRow) {
    picked = entry.id;
    ask(entry);
  }

  $effect(() => {
    checkpoints.entries.slice(0, THUMBS_ASKED).forEach(ask);
  });

  onMount(() => {
    const ask = () => toHost({ kind: ToHost.Checkpoints });
    ask();
    const timer = setInterval(ask, REFRESH_MS);

    return () => clearInterval(timer);
  });
</script>

<section class="tab" bind:clientWidth={width} data-testid="changes-tab-view">
  {#if showList}
    <div class="list" data-testid="changes-list">
      <header>
        <h1>changes</h1>
        {#if checkpoints.possible}<button type="button" class="fm-row now" data-testid="checkpoint-now" onclick={() => toHost({ kind: ToHost.CheckpointNow })}>save a checkpoint</button>{/if}
      </header>

      {#if git}<div class="git-area" data-testid="changes-git">{@render git()}</div>{/if}

      {#if checkpoints.said}
        <p class="said" data-testid="changes-said">
          {checkpoints.said.text}
          {#if checkpoints.said.undo}{@const undo = checkpoints.said.undo}<button type="button" class="link" data-testid="changes-said-undo" onclick={() => toHost({ kind: ToHost.CheckpointBack, ref: undo })}>undo</button>{/if}
        </p>
      {/if}

      {#if !checkpoints.possible && checkpoints.say}
        <p class="said" data-testid="changes-say">{checkpoints.say}</p>
      {/if}

      {#each sections as section (section.key)}
        <div class="point" data-testid="checkpoint">
          <div class="head">
            <b data-testid="checkpoint-title">{section.checkpoint?.title ?? 'since the last checkpoint'}</b>
            <span class="when">{section.checkpoint ? whenOf(section.checkpoint.at) : 'now'}</span>
            {#if section.checkpoint}{@const ref = section.checkpoint.ref}<button type="button" class="link" data-testid="checkpoint-back" onclick={() => toHost({ kind: ToHost.CheckpointBack, ref })}>go back here</button>{/if}
          </div>
          {#if section.checkpoint?.line}<p class="line">{section.checkpoint.line}</p>{/if}

          {#each section.entries as entry (entry.id)}
            {@const thumb = thumbOf(entry)}
            <div class="fm-row change" class:on={picked === entry.id} data-testid="change-row">
              <button type="button" class="what" data-testid="change-open" onclick={() => open(entry)}>
                {#if thumb}<img src={thumb} alt="" />{/if}
                <span class="words">
                  <b data-testid="change-title">{entry.title}</b>
                  <span>{byLine(entry)}</span>
                  {#if entry.line}<span>{entry.line}</span>{/if}
                </span>
              </button>
              {#if entry.undo}<button type="button" class="link" data-testid="change-undo" onclick={() => toHost({ kind: ToHost.ChangeUndoOne, id: entry.id })}>undo this</button>{/if}
            </div>
          {/each}
        </div>
      {:else}
        {#if !edits}<EmptyState line={uncommitted ? 'no edits to undo here yet' : 'nothing changed yet'} testid="changes-empty" />{/if}
      {/each}

      {#if edits}<div class="edits" data-testid="changes-edits">{@render edits()}</div>{/if}
    </div>
  {/if}

  {#if showStage && current}
    <div class="right">
      {#if narrow}<button type="button" class="fm-row back" data-testid="changes-back" onclick={() => (picked = null)}><ArrowLeft size={16} /><span>changes</span></button>{/if}
      <ChangesStage pair={pairOf(current)} title={current.title} />
      <button type="button" class="fm-row code" aria-expanded={codeOf === current.id} data-testid="changes-code" onclick={() => (codeOf = codeOf === current.id ? null : current.id)}>code</button>
      {#if codeOf === current.id}<pre class="files" data-testid="changes-files">{current.files.join('\n')}</pre>{/if}
    </div>
  {:else if !narrow && sections.length}
    <div class="right hint"><EmptyState line="pick a change to see it before and after" /></div>
  {/if}
</section>

<style>
  .tab {
    display: flex;
    height: 100%;
    min-width: 0;
    background: var(--sh-stage);
    color: var(--ui-text);
    font-size: var(--sh-text);
  }

  .list {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: var(--sh-gap);
    width: min(360px, 100%);
    padding: var(--sh-pad-l);
    overflow: auto;
  }

  .tab:has(.right) .list {
    border-right: 1px solid var(--sh-hover);
  }

  .list:only-child {
    flex: 1;
    width: 100%;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sh-gap);
  }

  .git-area {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: var(--sh-gap);
    --ui-text-sm: var(--sh-t13);
    --ui-input: var(--sh-card);
    --ui-input-hover: var(--sh-hover);
    --ui-field-border: transparent;
    --ui-field-border-hover: transparent;
    --ui-accent-solid: var(--sh-warm);
    --ui-radius-sm: 999px;
    --ui-radius-md: 18px;
    --ui-hit: var(--sh-h32);
  }

  .git-area :global(.branch-trigger) {
    height: var(--sh-h36);
    padding: 0 14px;
    border-radius: 999px;
  }

  .git-area :global(.changes-branch) {
    padding: 0;
  }

  .git-area :global(.git) {
    border-top: 0;
  }

  .git-area :global(.git .bar),
  .git-area :global(.git .body) {
    padding-right: 0;
    padding-left: 0;
  }

  .git-area :global(.git .primary) {
    padding: 0 14px;
    color: #fff;
  }

  .git-area :global(.git textarea) {
    padding: 10px 14px;
    border-radius: 16px;
  }

  .git-area :global(.git .line) {
    height: var(--sh-h32);
    padding: 0 14px;
  }

  .edits {
    flex: none;
    margin-top: var(--sh-pad);
  }

  h1 {
    margin: 0;
    font-size: var(--sh-t28);
    font-weight: 600;
    letter-spacing: -0.045em;
  }

  .now {
    width: auto;
    background: var(--sh-card);
  }

  .said {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--sh-small);
  }

  .point {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: var(--sh-pad);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sh-gap);
    padding: 0 var(--sh-row-pad);
  }

  .head b {
    flex: 1;
    min-width: 0;
    font-weight: 600;
  }

  .when,
  .line {
    color: var(--ui-text-3);
    font-size: var(--sh-small);
  }

  .line {
    margin: 0;
    padding: 0 var(--sh-row-pad);
  }

  .link {
    padding: 0 var(--sh-gap);
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--sh-small);
    cursor: pointer;
  }

  .link:hover {
    color: var(--sh-warm);
  }

  .change {
    gap: var(--sh-gap);
    padding-right: var(--sh-gap);
  }

  .change.on {
    background: var(--sh-hover);
  }

  .what {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--sh-row-gap);
    min-width: 0;
    padding: var(--sh-gap) 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .what img {
    flex: none;
    width: var(--sh-h44);
    height: var(--sh-h44);
    border-radius: var(--sh-r-row);
    background: var(--sh-panel);
    object-fit: cover;
  }

  .words {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .words b {
    font-weight: 500;
  }

  .words span {
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--sh-small);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .right {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    padding-bottom: var(--sh-pad);
    overflow: auto;
  }

  .hint {
    justify-content: center;
  }

  .back,
  .code {
    flex: none;
    width: auto;
    margin: 0 var(--sh-pad-l);
    color: var(--ui-text-2);
  }

  .files {
    margin: 0 var(--sh-pad-l);
    padding: var(--sh-pad);
    border-radius: var(--sh-r-row);
    background: var(--sh-panel);
    color: var(--ui-text-2);
    font-size: var(--sh-small);
  }
</style>
