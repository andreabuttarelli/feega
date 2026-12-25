<script lang="ts">
  import type { ChangeRow, Source } from '../messages';
  import { ReviewState, VerdictKind } from '../messages';
  import { diffStat } from '../host/change-diff';
  import type { FileDiff } from '../messages';
  import Code from '@lucide/svelte/icons/code';
  import FileText from '@lucide/svelte/icons/file-text';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { ACTION_LABEL, ChangeAction, rolesOf } from './change-actions';
  import { WordKind, wordDiff } from '../host/visual/word-diff';
  import { CARD_BACKGROUND } from './visual-card-bg';
  import BlastBadge from './BlastBadge.svelte';
  import DiffView from './DiffView.svelte';
  import FeegaSettings from './FeegaSettings.svelte';
  import CloudSave from './CloudSave.svelte';
  import { cloudWork } from './cloud-work-state.svelte';
  import GitCommit from './GitCommit.svelte';
  import { isSettings } from '../host/settings-safe/settings-path';
  import { git } from './git-state.svelte';
  import PrNotice from './PrNotice.svelte';
  import SyncNotice from './SyncNotice.svelte';
  import { visual } from './visual-state.svelte';

  let { changes: allChanges, asking = null, copyable = false, onselect, onopen, ondiff, onrevert, onrevertall, onscm, onai, onvisual = () => undefined, onreview = () => undefined, onfix = () => undefined, oncopy = () => undefined, rowsOnly = false }: { changes: ChangeRow[]; asking?: number | null; copyable?: boolean; onselect: (source: Source) => void; onopen: (source: Source) => void; ondiff: (id: number) => void; onrevert: (id: number) => void; onrevertall: () => void; onscm: () => void; onai: () => void; onvisual?: (id: number) => void; onreview?: (id: number) => void; onfix?: (id: number) => void; oncopy?: () => void; rowsOnly?: boolean } = $props();

  const AT = /^(.+):(\d+):(\d+)$/;
  const sourceOf = (at: string): Source | null => {
    const m = at.match(AT);
    return m ? { file: m[1], line: Number(m[2]), col: Number(m[3]) } : null;
  };
  const timeOf = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const countsOf = (file: FileDiff) => diffStat(file).split(' ').slice(-2).join(' ');
  const shortAt = (at: string) => at.split('/').pop() ?? at;

  const settingsRows = $derived(allChanges.filter((change) => change.files.length > 0 && change.files.every(isSettings)));
  const changes = $derived(allChanges.filter((change) => !settingsRows.includes(change)));

  const ALL = -1;
  const REVERT_TIMEOUT_MS = 30_000;
  let reverting = $state<number | null>(null);
  let confirming = $state<number | null>(null);
  let expanded = $state<number | null>(null);

  function lazyShots(node: HTMLElement, change: ChangeRow) {
    const fetchOnce = () => {
      if (visual.shots[change.id] === undefined) {
        onvisual(change.id);
      }
    };
    if (typeof IntersectionObserver === 'undefined') {
      fetchOnce();
      return;
    }
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        watcher.disconnect();
        fetchOnce();
      }
    });
    watcher.observe(node);
    return { destroy: () => watcher.disconnect() };
  }

  const toggle = (id: number) => (expanded = expanded === id ? null : id);

  const NO_PREVIEW = 'No preview';
  let showing = $state<number | null>(null);
  let broken = $state<Record<string, boolean>>({});
  let paneWidth = $state(0);
  let dims = $state<Record<string, [number, number]>>({});
  const GAP_PX = 8;
  const CARD_PAD_PX = 16;
  const ARROW_PX = 12;
  const MAX_SHOT_H_PX = 120;
  const ICON_PX = 13;
  const stackedAt = (id: number) => paneWidth > 0 && 2 * (frameOf(id).w + CARD_PAD_PX) + 2 * GAP_PX + ARROW_PX > paneWidth;
  const pairRoom = (id: number) => (stackedAt(id) ? paneWidth - CARD_PAD_PX : (paneWidth - 2 * GAP_PX - ARROW_PX) / 2 - CARD_PAD_PX);
  const asked = new Map<number, boolean>();

  function toggleVisual(change: ChangeRow) {
    showing = showing === change.id ? null : change.id;
    if (showing === null) {
      return;
    }
    asked.set(change.id, change.shots === true);
    onvisual(change.id);
  }

  $effect(() => {
    const change = changes.find((one) => one.id === showing);
    if (change?.shots && asked.get(change.id) === false) {
      asked.set(change.id, true);
      onvisual(change.id);
    }
  });

  const frameOf = (id: number) => {
    const sides = [dims[`${id}-before`], dims[`${id}-after`]].filter((d) => d !== undefined);
    return { w: Math.max(0, ...sides.map((d) => d[0])), h: Math.max(0, ...sides.map((d) => d[1])) };
  };
  const scaleOf = (id: number, room: number) => {
    const { w, h } = frameOf(id);
    return w > 0 && room > 0 ? Math.min(1, room / w, MAX_SHOT_H_PX / h) : 1;
  };
  const sizeStyle = (id: number, side: string, room: number) => {
    const d = dims[`${id}-${side}`];
    const k = scaleOf(id, room);
    return d ? `width:${Math.round(d[0] * k)}px;height:${Math.round(d[1] * k)}px` : '';
  };
  const measured = (id: number, side: string, image: HTMLImageElement) => (dims[`${id}-${side}`] = [image.naturalWidth, image.naturalHeight]);
  const ACTION_ICON = { [ChangeAction.Review]: Sparkles, [ChangeAction.Open]: FileText, [ChangeAction.Diff]: Code, [ChangeAction.Revert]: Undo2 };
  const srcOf = (png: string) => `data:image/png;base64,${png}`;
  const WORD_TAG = { [WordKind.Same]: 'span', [WordKind.Removed]: 'del', [WordKind.Added]: 'ins' } as const;
  let seen: ChangeRow[] | null = null;

  $effect(() => {
    if (changes !== seen) {
      seen = changes;
      reverting = null;
    }
  });

  $effect(() => {
    if (asking !== null) {
      reverting = null;
    }
  });

  $effect(() => {
    if (reverting === null) {
      return;
    }
    const timer = setTimeout(() => (reverting = null), REVERT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  });

  const fileCount = $derived(new Set(changes.flatMap((change) => change.files)).size || changes.length);

  const focusOnMount = (node: HTMLElement) => node.focus();

  function revert(id: number) {
    confirming = null;
    reverting = id;
    if (id === ALL) {
      onrevertall();
      return;
    }
    onrevert(id);
  }
</script>

{#snippet spinner()}<span class="spinner" aria-hidden="true"></span>{/snippet}

<div class="changes" class:rows-only={rowsOnly} data-testid="changes">
  {#if !rowsOnly}
    <SyncNotice />
    <PrNotice {onai} />
  {/if}
  <div class="list" data-testid={rowsOnly ? 'change-edits' : 'changes-list'}>
    {#if !changes.length}<p class="empty">No edits yet in this workspace.</p>{:else}<h4 class="list-title" data-testid="changes-title">{git.view?.feega.length ? 'Included in this commit' : 'Edits'}</h4>{/if}
    {#each changes as change (change.id)}
      {@const source = sourceOf(change.at)}
      {@const roles = rolesOf({ reviewed: change.review !== undefined })}
      <div class="row">
        <button type="button" class="what" onclick={() => source && onselect(source)}>
          {#if change.summary}
            <span class="summary" data-testid="change-summary">{change.summary}</span>
          {:else}
            <strong>{change.prop}</strong>
            <span class="value">{change.value}</span>
          {/if}
        </button>
        {#if change.shots}
          {@const thumb = visual.shots[change.id]}
          <div class="thumbs" data-testid="change-thumbs" use:lazyShots={change}>
            {#if thumb}
              {#each [['before', thumb.before], ['after', thumb.after]] as [side, png] (side)}
                <span class="thumb" data-testid="thumb-{side}" title={side === 'before' ? 'Before' : 'After'}>
                  {#if png}<img src={srcOf(png)} alt="{side} the edit" loading="lazy" />{/if}
                </span>
              {/each}
            {/if}
          </div>
        {/if}
        <div class="review">
          {#if change.agent}<span class="agent-badge" data-testid="agent-badge">by agent</span>{/if}
          <span class="meta">{shortAt(change.at)}{change.scope ? ` · ${change.scope}` : ''}</span>
          {#each change.diffs ?? [] as file (file.path)}
            <button type="button" class="stat" data-testid="change-stat" aria-expanded={expanded === change.id} title={file.path} onclick={() => toggle(change.id)}>{countsOf(file)}</button>
          {/each}
          <span class="meta">{timeOf(change.time)}{change.by ? ` · by ${change.by}` : ''}</span>
          {#if change.diffs?.length || change.shots}<button type="button" class="stat visual-toggle" data-testid="change-visual" aria-expanded={showing === change.id} onclick={() => toggleVisual(change)}>Visual</button>{/if}
          {#if change.blast}<BlastBadge blast={change.blast} {onopen} />{/if}
        </div>
        {#if expanded === change.id}
          <DiffView diffs={change.diffs ?? []} />
        {/if}
        {#if showing === change.id}
          {@const pair = visual.shots[change.id]}
          <div class="visual" data-testid="change-visual-panel" bind:clientWidth={paneWidth}>
            {#if change.text}
              <p class="words block" data-testid="word-diff">{#each wordDiff(change.text.was, change.text.now) as part, i (i)}{#if i > 0}{' '}{/if}<svelte:element this={WORD_TAG[part.kind]} class="word {part.kind}">{part.text}</svelte:element>{/each}</p>
            {/if}
            {#if pair === undefined}
              <p class="nopreview">Loading…</p>
            {:else if pair === null}
              <p class="nopreview" data-testid="no-preview">{NO_PREVIEW}</p>
            {:else}
              <div class="pair" class:stacked={stackedAt(change.id)}>
                {#each [['before', pair.before], ['after', pair.after]] as [side, png], i (side)}
                  {#if i === 1}<span class="arrow" data-testid="visual-arrow" aria-hidden="true">→</span>{/if}
                  <figure class="card" data-testid="visual-{side}" style:background-color={CARD_BACKGROUND}>
                    <figcaption class="head"><span class="chip">{side === 'before' ? 'Before' : 'After'}</span></figcaption>
                    {#if png && !broken[`${change.id}-${side}`]}
                      <img src={srcOf(png)} alt="{side} the edit" style={sizeStyle(change.id, side, pairRoom(change.id))} onload={(e) => measured(change.id, side, e.currentTarget)} onerror={() => (broken[`${change.id}-${side}`] = true)} />
                    {:else}
                      <span class="nopreview">{NO_PREVIEW}</span>
                    {/if}
                  </figure>
                {/each}
              </div>
            {/if}
          </div>
        {/if}
        <div class="acts" data-testid="change-actions">
          <button type="button" class="act primary" data-role="primary" data-testid="change-review" title={roles.primaryLabel} aria-label={roles.primaryLabel} disabled={change.review?.state === ReviewState.Running} onclick={() => onreview(change.id)}><Sparkles size={ICON_PX} /><span class="lbl">{roles.primaryLabel}</span></button>
          {#if source}<button type="button" class="act secondary" data-role="secondary" data-testid="change-open" title="Open the source" aria-label="Open the source" onclick={() => onopen(source)}><FileText size={ICON_PX} /><span class="lbl">{ACTION_LABEL[ChangeAction.Open]}</span></button>{/if}
          <button type="button" class="act secondary" data-role="secondary" data-testid="change-diff-btn" title="Open the diff in the editor" aria-label="Open the diff in the editor" onclick={() => ondiff(change.id)}><Code size={ICON_PX} /><span class="lbl">{ACTION_LABEL[ChangeAction.Diff]}</span></button>
          {#if confirming === change.id}
            <span class="tertiary-group">
              <span class="ask">Revert this edit?</span>
              <button type="button" class="act danger" data-testid="revert-one-yes" onclick={() => revert(change.id)}>Revert</button>
              <button type="button" class="act secondary" data-testid="revert-one-cancel" use:focusOnMount onclick={() => (confirming = null)}>Cancel</button>
            </span>
          {:else}
            <button type="button" class="act tertiary" data-role="tertiary" data-testid="revert-one" title="Revert this edit" aria-label="Revert this edit" disabled={reverting !== null} aria-busy={reverting === change.id} onclick={() => (confirming = change.id)}>{#if reverting === change.id}{@render spinner()}<span class="lbl">Reverting…</span>{:else}<Undo2 size={ICON_PX} /><span class="lbl">{ACTION_LABEL[ChangeAction.Revert]}</span>{/if}</button>
          {/if}
        </div>
        {#if change.review}
          {@const review = change.review}
          <p class="verdict chip-verdict chip" data-testid="review-verdict" data-state={review.state === ReviewState.Done ? review.verdict.kind : review.state}>
            {#if review.state === ReviewState.Running}
              {@render spinner()}Reviewing…
            {:else if review.state === ReviewState.Failed}
              ⚠ {review.reason}
            {:else if review.verdict.kind === VerdictKind.Good}
              ✓ Looks good
            {:else if review.verdict.kind === VerdictKind.Issue}
              <span class="reason" title={review.verdict.reason}>⚠ {review.verdict.reason}</span>
              {#if review.verdict.suggestion}<button type="button" class="act ghost" data-testid="review-apply" onclick={() => onfix(change.id)}>Apply suggestion</button>{/if}
            {:else}
              ? Could not read the review
            {/if}
          </p>
        {/if}
      </div>
    {/each}
    {#if !rowsOnly || settingsRows.length}<FeegaSettings rows={settingsRows} />{/if}
  </div>
  {#if !rowsOnly}<div class="dock" data-testid="changes-dock">
    {#if cloudWork.work}<CloudSave />{:else}<GitCommit {changes} {onai} {onscm} />{/if}
    {#if changes.length || copyable}<div class="footer">
      {#if confirming === ALL}
        <div class="confirm" role="alertdialog" aria-label="Discard all changes" data-testid="discard-confirm">
          <p>Discard changes in {fileCount} {fileCount === 1 ? 'file' : 'files'}? This can't be undone.</p>
          <div class="confirm-actions">
            <button type="button" class="discard" data-testid="discard-yes" onclick={() => revert(ALL)}>Discard</button>
            <button type="button" class="cancel" data-testid="discard-cancel" use:focusOnMount onclick={() => (confirming = null)}>Cancel</button>
          </div>
        </div>
      {:else}
        <button type="button" class="copy-session" data-testid="copy-session" onclick={oncopy}>Copy for agent</button>
        {#if changes.length}<button type="button" class="discard" data-testid="discard-all" disabled={reverting !== null} aria-busy={reverting === ALL} onclick={() => (confirming = ALL)}>{#if reverting === ALL}{@render spinner()}Discarding…{:else}Discard all changes{/if}</button>{/if}
      {/if}
    </div>{/if}
  </div>{/if}
</div>

<style>
  .changes {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    font-size: var(--ui-text-sm);
  }

  .list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  .rows-only {
    height: auto;
  }

  .rows-only .list {
    overflow: visible;
  }

  .dock {
    flex: none;
    background: var(--ui-panel);
  }

  .footer {
    display: flex;
    justify-content: space-between;
    padding: 4px 12px 8px;
    border-top: 1px solid var(--ui-divider);
  }

  .copy-session {
    padding: 2px 4px;
    border: 0;
    background: none;
    color: var(--ui-fg);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .copy-session:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .discard {
    padding: 2px 4px;
    border: 0;
    background: none;
    color: var(--ui-danger, #e5484d);
    font: inherit;
    font-size: var(--ui-text-xs);
    opacity: 0.8;
    cursor: pointer;
  }

  .confirm {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
  }

  .confirm p {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .confirm-actions {
    display: flex;
    gap: 8px;
  }

  .cancel {
    padding: 2px 4px;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .ask {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .link.danger {
    color: var(--ui-danger, #e5484d);
  }

  .discard:hover:not(:disabled) {
    opacity: 1;
  }

  .discard:disabled {
    color: var(--ui-text-3);
    cursor: default;
  }

  .row {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .what {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .value {
    overflow: hidden;
    max-width: 140px;
    color: var(--ui-text-2);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .agent-badge {
    padding: 0 5px;
    border-radius: var(--ui-radius-md);
    background: color-mix(in srgb, var(--ui-accent) 18%, transparent);
    color: var(--ui-accent);
  }

  .summary {
    width: 100%;
    color: var(--ui-text);
  }

  .review {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    font-size: var(--ui-text-xs);
  }

  .stat {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    cursor: pointer;
  }

  .stat:hover {
    color: var(--ui-text);
  }

  .visual-toggle {
    padding: 1px 8px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--ui-text) 8%, transparent);
    color: var(--ui-text-2);
  }

  .visual-toggle[aria-expanded='true'] {
    background: color-mix(in srgb, var(--ui-text) 16%, transparent);
    color: var(--ui-text);
  }

  .thumbs {
    display: flex;
    gap: var(--ui-space-2);
    min-height: var(--thumb-h);
    margin: 2px 0;
    --thumb-w: 48px;
    --thumb-h: 32px;
  }

  .thumb {
    display: block;
    box-sizing: border-box;
    width: var(--thumb-w);
    height: var(--thumb-h);
    overflow: hidden;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .thumb img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center;
  }

  .visual {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 4px;
  }

  .block {
    margin: 0;
    padding: 8px 10px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--ui-text) 5%, transparent);
    line-height: 1.6;
  }

  .word {
    padding: 0 3px;
    border-radius: 4px;
  }

  .word.same {
    padding: 0;
  }

  .word.removed {
    background: color-mix(in srgb, var(--ui-danger, #d33) 16%, transparent);
    color: var(--ui-danger, #d33);
    text-decoration: line-through;
  }

  .word.added {
    background: color-mix(in srgb, var(--ui-success, #2a9d4a) 16%, transparent);
    color: var(--ui-success, #2a9d4a);
    text-decoration: none;
  }

  .pair {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 8px;
  }

  .pair.stacked {
    grid-template-columns: 1fr;
  }

  .arrow {
    color: var(--ui-text-3);
    font-size: var(--ui-text-sm);
  }

  .pair.stacked .arrow {
    display: none;
  }

  .card {
    display: flex;
    flex-direction: column;
    align-items: center;
    box-sizing: border-box;
    min-width: 0;
    margin: 0;
    padding: 0 8px 8px;
    border: 1px solid var(--ui-divider);
    border-radius: 8px;
  }

  .card img {
    display: block;
    max-width: none;
  }

  .card .head {
    align-self: stretch;
    padding: 6px 0;
  }

  .card .chip {
    display: inline-block;
    padding: 1px 6px;
    border-radius: var(--ui-radius-full);
    background: rgba(0, 0, 0, 0.25);
    color: #fff;
    font-size: 10px;
    line-height: 14px;
  }

  .nopreview {
    margin: 0;
    padding: 8px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .card .nopreview {
    padding: 4px 0;
    color: #fff;
  }

  .row {
    container-type: inline-size;
  }

  .row > * {
    flex-shrink: 0;
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid var(--ui-divider);
  }

  .act {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--ui-text-2);
    font: inherit;
    font-size: 12px;
    white-space: nowrap;
    cursor: pointer;
  }

  .act:hover:not(:disabled) {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .act:disabled {
    color: var(--ui-text-3);
    cursor: default;
  }

  .act.primary {
    background: color-mix(in srgb, var(--ui-text) 9%, transparent);
    color: var(--ui-text);
  }

  .act.primary:hover:not(:disabled) {
    background: color-mix(in srgb, var(--ui-text) 15%, transparent);
  }

  .act.tertiary {
    margin-left: auto;
    color: var(--ui-text-3);
  }

  .act.tertiary:hover:not(:disabled),
  .act.danger {
    background: color-mix(in srgb, var(--ui-danger, #e5484d) 14%, transparent);
    color: var(--ui-danger, #e5484d);
  }

  .tertiary-group {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
  }

  @container (max-width: 340px) {
    .act.tertiary .lbl {
      display: none;
    }
  }

  @container (max-width: 300px) {
    .act:not(.primary) .lbl {
      display: none;
    }
  }

  .verdict {
    display: flex;
    align-items: center;
    gap: 8px;
    align-self: stretch;
    margin: 8px 0 0;
    padding: 3px 4px 3px 8px;
    border-radius: 6px;
    background: color-mix(in srgb, var(--ui-text) 7%, transparent);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .verdict[data-state='good'] {
    background: color-mix(in srgb, var(--ui-success, #2a9d4a) 15%, transparent);
    color: var(--ui-success, #2a9d4a);
  }

  .verdict[data-state='issue'],
  .verdict[data-state='failed'] {
    background: color-mix(in srgb, var(--ui-orange, #e8912d) 16%, transparent);
    color: var(--ui-text);
  }

  .reason {
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .verdict .act {
    flex: none;
    white-space: nowrap;
    height: 22px;
    font-size: 11px;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-accent);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .spinner {
    display: inline-block;
    width: 10px;
    height: 10px;
    border: 1.5px solid currentColor;
    border-right-color: transparent;
    border-radius: var(--ui-radius-full);
    vertical-align: -1px;
    animation: spin 0.7s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .link[aria-busy='true']:disabled {
    opacity: 1;
  }

  .link:disabled {
    color: var(--ui-text-3);
    cursor: default;
  }

  .list-title {
    margin: 0;
    padding: 8px 12px 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-weight: 500;
  }

  .empty {
    padding: 12px;
    color: var(--ui-text-2);
  }
</style>
