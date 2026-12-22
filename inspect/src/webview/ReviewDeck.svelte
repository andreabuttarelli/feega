<script lang="ts">
  import { canvasFrame } from '../page-effects';
  import { onDestroy, onMount } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Clock from '@lucide/svelte/icons/clock';
  import PenLine from '@lucide/svelte/icons/pen-line';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import X from '@lucide/svelte/icons/x';
  import AgentAvatar from './AgentAvatar.svelte';
  import { markdown } from './ai-markdown';
  import { Badge } from './agent-badge';
  import { VERDICT_OF_KEY, Verdict, deferCard, filesOf, orderCards, staleNoteOf, verdictOfDrag, type DeckCard, type DeckTake } from './review-deck';

  type Props = { cards: DeckCard[]; base: string; variantUrl: (variant: string) => string | null; focus?: string | null; ondecide: (verdict: Verdict, take: DeckTake, card: DeckCard) => void };

  let { cards, base, variantUrl, focus = null, ondecide }: Props = $props();

  type Decision = { card: DeckCard; take: DeckTake; verdict: Verdict; timer: ReturnType<typeof setTimeout> };

  const CONNECT_GITHUB_URL = 'https://docs.feega.app/editing/review-deck/';
  const UNDO_WINDOW_MS = 4000;
  const FLING_MS = 280;
  const DESKTOP_WIDTH = 1280;
  const DESKTOP_HEIGHT = 800;
  const FLING_PX = 420;
  const STACK_SHOWN = 3;
  const EMPTY_PIXELS = [[3, 0], [4, 0], [2, 1], [5, 1], [1, 2], [6, 2], [1, 3], [6, 3], [1, 4], [6, 4], [2, 5], [5, 5], [3, 6], [4, 6], [3, 3], [4, 3]];
  const TILT_DEG_PER_PX = 0.05;
  const MAX_SHOWN_FILES = 8;
  const LEADING_HEADING = /^#{1,6}\s+(.+)/;
  const TITLE_MARKDOWN = /\*\*|`|#+\s*/g;
  const TURN_ACTIONS = new Set([Verdict.Edit, Verdict.Redo]);
  const STAMP_OF: Record<Verdict, string> = {
    [Verdict.Accept]: 'Accept',
    [Verdict.Discard]: 'Discard',
    [Verdict.Edit]: 'Tweak',
    [Verdict.Redo]: 'Another'
  };

  let decisions = $state.raw<Decision[]>([]);
  let parked = $state<string[]>([]);
  let deferred = $state<string[]>([]);
  let dx = $state(0);
  let dy = $state(0);
  let dragging = $state(false);
  let flung = $state<Verdict | null>(null);
  let holdBefore = $state(false);
  let variantAt = $state(0);
  let routeAt = $state(0);
  let previewW = $state(300);
  let root: HTMLElement | undefined = $state();
  let origin = { x: 0, y: 0 };

  const open = $derived(cards.filter((card) => !parked.includes(card.key) && !decisions.some((d) => d.card.key === card.key)));
  const waiting = $derived(orderCards(open, deferred, focus));
  const top = $derived(waiting[0]);
  const take = $derived(top ? top.takes[Math.min(variantAt, top.takes.length - 1)] : null);
  const route = $derived(take ? take.shape.routes[Math.min(routeAt, take.shape.routes.length - 1)] : '/');
  const scale = $derived(previewW / DESKTOP_WIDTH);
  const pathOf = (url: string | null, at: string) => (url ? `${url.replace(/\/$/, '')}${at}` : null);
  const afterSrc = $derived(take ? pathOf(variantUrl(take.proposal.variant), route) : null);
  const beforeSrc = $derived(pathOf(base, route));
  function cleanTitle(raw: string): string {
    return raw.replace(TITLE_MARKDOWN, '').trim();
  }

  function splitArticle(titleIn: string, bodyIn: string): { title: string; body: string } {
    const lines = bodyIn.split('\n');
    const firstHeading = lines[0]?.trim().match(LEADING_HEADING);
    const useHeading = Boolean(firstHeading && (!titleIn.trim() || titleIn.trim() === bodyIn.trim()));
    const title = cleanTitle(useHeading ? firstHeading![1] : titleIn);
    const body = useHeading ? lines.slice(1).join('\n').trimStart() : bodyIn;

    return { title, body };
  }

  const article = $derived(splitArticle(take?.run?.prompt || take?.proposal.line || '', take?.run?.summary || take?.proposal.line || ''));
  const noteFiles = $derived(take?.run?.files ?? []);
  const shownFiles = $derived(noteFiles.slice(0, MAX_SHOWN_FILES));
  const moreFiles = $derived(Math.max(0, noteFiles.length - MAX_SHOWN_FILES));
  const staleNote = $derived(take ? staleNoteOf(take) : null);
  const fileCount = $derived(top ? filesOf(top) : 0);
  const fileLabel = $derived(`${fileCount} ${fileCount === 1 ? 'file' : 'files'}`);
  const progress = $derived(cards.length > 0 ? Math.min(100, ((cards.length - waiting.length + (waiting.length > 0 ? 1 : 0)) / cards.length) * 100) : 0);
  const lead = $derived(decisions.at(-1));

  function commit(decision: Decision) {
    clearTimeout(decision.timer);
    decisions = decisions.filter((d) => d !== decision);
    ondecide(decision.verdict, decision.take, decision.card);
  }

  function decide(verdict: Verdict) {
    if (!top || !take || flung || (verdict === Verdict.Accept && staleNote)) {
      return;
    }

    flung = verdict;
    const card = top;
    const chosen = take;

    setTimeout(() => {
      if (TURN_ACTIONS.has(verdict)) {
        parked = [...parked, card.key];
        ondecide(verdict, chosen, card);
      } else {
        const decision: Decision = { card, take: chosen, verdict, timer: setTimeout(() => commit(decision), UNDO_WINDOW_MS) };
        decisions = [...decisions, decision];
      }

      flung = null;
      dx = 0;
      dy = 0;
      variantAt = 0;
      routeAt = 0;
    }, FLING_MS);
  }

  function defer() {
    if (!top || flung || waiting.length < 2) {
      return;
    }

    deferred = deferCard(deferred, top.key);
    variantAt = 0;
    routeAt = 0;
    dx = 0;
    dy = 0;
  }

  function undo() {
    const last = decisions.at(-1);
    if (!last) {
      return;
    }

    clearTimeout(last.timer);
    decisions = decisions.slice(0, -1);
  }

  function keydown(event: KeyboardEvent) {
    if ((event.metaKey || event.ctrlKey) && event.key === 'z') {
      event.preventDefault();
      undo();
      return;
    }

    const verdict = VERDICT_OF_KEY[event.key];
    if (verdict && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      decide(verdict);
    } else if ((event.key === 'l' || event.key === 'L') && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      defer();
    } else if (event.key === 'b') {
      holdBefore = true;
    }
  }

  const keyup = (event: KeyboardEvent) => (event.key === 'b' ? (holdBefore = false) : undefined);

  function down(event: PointerEvent) {
    if ((event.target as HTMLElement).closest('button, a, video, .note-body')) {
      return;
    }

    dragging = true;
    origin = { x: event.clientX, y: event.clientY };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent) {
    if (dragging) {
      dx = event.clientX - origin.x;
      dy = event.clientY - origin.y;
    }
  }

  function up() {
    if (!dragging) {
      return;
    }

    dragging = false;
    const verdict = verdictOfDrag(dx, dy);
    if (verdict) {
      decide(verdict);
    } else {
      dx = 0;
      dy = 0;
    }
  }

  const FLING: Record<Verdict, { x: number; y: number }> = {
    [Verdict.Accept]: { x: FLING_PX, y: 0 },
    [Verdict.Discard]: { x: -FLING_PX, y: 0 },
    [Verdict.Edit]: { x: 0, y: -FLING_PX },
    [Verdict.Redo]: { x: 0, y: FLING_PX }
  };

  const shiftOf = (index: number) => {
    if (index === 0) {
      const to = flung ? FLING[flung] : { x: dx, y: dy };

      return `translate3d(${to.x}px, ${to.y}px, 0) rotate(${to.x * TILT_DEG_PER_PX}deg)`;
    }

    return `translate3d(0, ${index * 10}px, 0) scale(${1 - index * 0.035})`;
  };

  const hint = $derived(verdictOfDrag(dx, dy) ?? (dragging ? null : flung));

  onMount(() => root?.focus());
  onDestroy(() => decisions.forEach(commit));
</script>

<section class="deck" bind:this={root} tabindex="-1" role="group" aria-label="Review" data-testid="review-deck" onkeydown={keydown} onkeyup={keyup}>
  <header class="head">
    <div class="progress-track" aria-hidden="true">
      <div class="progress-fill" style:width="{progress}%"></div>
    </div>
    {#if waiting.length > 0}<span class="count" data-testid="review-count">{waiting.length} left</span>{/if}
  </header>
  {#if top && take}
    <div class="stack">
      {#each waiting.slice(0, STACK_SHOWN).toReversed() as card, reversed (card.key)}
        {@const index = Math.min(waiting.length, STACK_SHOWN) - 1 - reversed}
        <article class="card" class:front={index === 0} class:dragging class:settling={!dragging} style:transform={shiftOf(index)} style:z-index={STACK_SHOWN - index} data-testid="review-card" data-proposal={card.takes[0].proposal.id} onpointerdown={index === 0 ? down : undefined} onpointermove={index === 0 ? move : undefined} onpointerup={index === 0 ? up : undefined} onpointercancel={index === 0 ? up : undefined}>
          {#if index === 0}
            <div class="card-head">
              <h4 class="card-title" title={article.title} data-testid={afterSrc ? 'review-line' : undefined}>{article.title}</h4>
              <p class="card-why">
                <span>{take.proposal.agent}</span>
                <span aria-hidden="true">·</span>
                <span>{route}</span>
                <span aria-hidden="true">·</span>
                <span data-testid="review-files">{fileLabel}</span>
                {#if take.run?.pr}
                  <span aria-hidden="true">·</span>
                  <a href={take.run.pr.url} data-testid="review-pr">PR #{take.run.pr.number}</a>
                {:else if take.run}
                  <span aria-hidden="true">·</span>
                  <a href={CONNECT_GITHUB_URL} data-testid="review-connect">connect GitHub to get PRs</a>
                {/if}
              </p>
            </div>
            <div class="artifact-wrap">
              <div class="artifact" class:is-preview={Boolean(afterSrc)}>
                {#if afterSrc}
                  <div class="preview" bind:clientWidth={previewW}>
                    <div class="frames" style:width="{DESKTOP_WIDTH}px" style:height="{DESKTOP_HEIGHT}px" style:transform="scale({scale})">
                      {#if beforeSrc}<iframe {...canvasFrame} class="shot" title="Before" src={beforeSrc} tabindex="-1" data-testid="review-before"></iframe>{/if}
                      {#if !staleNote}<iframe {...canvasFrame} class="shot" class:hidden={holdBefore} title="After" src={afterSrc} tabindex="-1" data-testid="review-after"></iframe>{/if}
                    </div>
                    <span class="tag" data-testid="review-which">{staleNote ? 'Current page' : holdBefore ? 'Before' : 'After'}</span>
                    {#if !staleNote}<button type="button" class="hold" aria-label="Hold to see before" data-testid="review-hold" onpointerdown={() => (holdBefore = true)} onpointerup={() => (holdBefore = false)} onpointerleave={() => (holdBefore = false)}>Hold for before</button>{/if}
                    {#if take.shape.routes.length > 1}
                      <div class="pager routes" data-testid="review-routes">
                        <button type="button" aria-label="Previous page" onclick={() => (routeAt = (routeAt + take.shape.routes.length - 1) % take.shape.routes.length)}><ChevronLeft size={12} /></button>
                        <span>{route} · {routeAt + 1}/{take.shape.routes.length}</span>
                        <button type="button" aria-label="Next page" onclick={() => (routeAt = (routeAt + 1) % take.shape.routes.length)}><ChevronRight size={12} /></button>
                      </div>
                    {/if}
                  </div>
                {:else}
                  <div class="note" data-testid="review-note-card">
                    <div class="note-head">
                      <AgentAvatar seed={take.proposal.agent} provider={take.proposal.agent} label={take.proposal.agent} size={24} badge={Badge.Hidden} />
                      <span class="note-agent">{take.proposal.agent}</span>
                      <span class="note-meta">{fileLabel}</span>
                    </div>
                    <div class="note-body article" data-testid="review-line">{@html article.body ? markdown(article.body) : ''}</div>
                    {#if shownFiles.length > 0}
                      <ul class="note-files" data-testid="review-note-files">
                        {#each shownFiles as path}
                          <li>{path}</li>
                        {/each}
                        {#if moreFiles > 0}
                          <li class="note-more">+{moreFiles} more</li>
                        {/if}
                      </ul>
                    {/if}
                  </div>
                {/if}
              </div>
              {#if !staleNote}<button type="button" class="tweak-fab" title="Open in editor (↑)" aria-label="Tweak by hand" data-testid="review-edit" onclick={() => decide(Verdict.Edit)}>
                <PenLine size={14} />
              </button>{/if}
            </div>
            {#if hint}<span class="stamp" data-verdict={hint}>{STAMP_OF[hint]}</span>{/if}
            {#if card.takes.length > 1}
              <div class="pager variants" data-testid="review-variants">
                <button type="button" aria-label="Previous version" onclick={() => ((variantAt = (variantAt + card.takes.length - 1) % card.takes.length), (routeAt = 0))}><ChevronLeft size={12} /></button>
                <span>Version {variantAt + 1} of {card.takes.length}</span>
                <button type="button" aria-label="Next version" onclick={() => ((variantAt = (variantAt + 1) % card.takes.length), (routeAt = 0))}><ChevronRight size={12} /></button>
              </div>
            {/if}
          {/if}
        </article>
      {/each}
    </div>
    {#if staleNote}
      <p class="stale" role="status" data-testid="review-stale">{staleNote}</p>
    {/if}
    <div class="actions">
      <button type="button" class="act circle no" title="Discard (←)" aria-label="Discard" data-testid="review-discard" onclick={() => decide(Verdict.Discard)}>
        <X size={18} aria-hidden="true" />
      </button>
      <button type="button" class="act circle later" title="Decide later (L)" aria-label="Decide later" data-testid="review-later" disabled={waiting.length < 2} onclick={defer}>
        <Clock size={16} aria-hidden="true" />
      </button>
      {#if staleNote}
        <button type="button" class="act primary" title="Ask for another version (↓)" data-testid="review-redo" onclick={() => decide(Verdict.Redo)}>
          <RefreshCw size={16} aria-hidden="true" />
          <span>Another version</span>
        </button>
        <button type="button" class="act circle tweak" title="Tweak by hand (↑)" aria-label="Tweak by hand" data-testid="review-edit" onclick={() => decide(Verdict.Edit)}>
          <PenLine size={16} aria-hidden="true" />
        </button>
      {:else}
        <button type="button" class="act primary" title="Accept (→)" data-testid="review-accept" onclick={() => decide(Verdict.Accept)}>
          <Check size={16} aria-hidden="true" />
          <span>Apply changes</span>
        </button>
        <button type="button" class="act circle redo" title="Ask for another version (↓)" aria-label="Another version" data-testid="review-redo" onclick={() => decide(Verdict.Redo)}>
          <RefreshCw size={16} aria-hidden="true" />
        </button>
      {/if}
    </div>
  {:else}
    <div class="empty" data-testid="review-empty">
      <svg class="pixels" viewBox="0 0 8 8" width="40" height="40" shape-rendering="crispEdges" aria-hidden="true" data-testid="review-empty-icon">
        {#each EMPTY_PIXELS as [px, py]}<rect x={px} y={py} width="1" height="1" />{/each}
      </svg>
      <strong>Nothing new right now</strong>
      <p class="empty-hint">Proposals and agent runs waiting for your review show up here.</p>
    </div>
  {/if}
  {#if lead}
    <button type="button" class="undo" data-testid="review-undo" onclick={undo}><Undo2 size={12} /> Undo {lead.verdict === Verdict.Accept ? 'accept' : 'discard'} <kbd>⌘Z</kbd></button>
  {/if}
</section>

<style>
  .deck {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 4px 0 0;
    outline: none;
    user-select: none;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .progress-track {
    flex: 1;
    height: 4px;
    overflow: hidden;
    border-radius: 999px;
    background: var(--ui-divider);
  }

  .progress-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--ui-text);
    transition: width 240ms ease;
  }

  .count {
    flex: none;
    color: var(--ui-text-2);
    font-size: 12px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .stack {
    position: relative;
    padding-bottom: 14px;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 24px;
    border-radius: 20px;
    background: var(--ui-panel);
    box-shadow: 0 10px 30px rgb(0 0 0 / 0.14), 0 0 0 1px var(--ui-divider);
    touch-action: none;
    will-change: transform;
  }

  .card.front {
    position: relative;
    cursor: grab;
  }

  .card:not(.front) {
    position: absolute;
    inset: 0 0 14px;
    background: color-mix(in srgb, var(--ui-text) 3%, var(--ui-panel));
  }

  .card.dragging {
    cursor: grabbing;
  }

  .card.settling {
    transition: transform 380ms cubic-bezier(0.16, 1.02, 0.3, 1);
  }

  .card-head {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .card-title {
    margin: 0;
    color: var(--ui-text);
    font-size: 20px;
    font-weight: 650;
    line-height: 1.25;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .card-why {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin: 0;
    color: var(--ui-text-2);
    font-size: 13px;
    line-height: 1.5;
  }

  .card-why a {
    color: var(--ui-accent);
    text-decoration: none;
  }

  .card-why a:hover {
    text-decoration: underline;
  }

  .artifact-wrap {
    position: relative;
    width: min(100%, calc(var(--deck-preview-max-h, 9999px) * 1.6));
    margin: 0 auto;
  }

  .artifact {
    overflow: hidden;
    border: 1px solid var(--ui-divider);
    border-radius: 14px;
    background: var(--ui-backdrop);
  }

  .artifact.is-preview {
    padding: 0;
  }

  .preview {
    position: relative;
    overflow: hidden;
    aspect-ratio: 16 / 10;
    background: var(--ui-input);
  }

  .frames {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
  }

  .shot {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
    background: #fff;
    pointer-events: none;
  }

  .shot.hidden {
    opacity: 0;
  }

  .tag {
    position: absolute;
    top: 8px;
    left: 8px;
    padding: 2px 8px;
    border-radius: var(--ui-radius-sm);
    background: rgb(0 0 0 / 0.65);
    color: #fff;
    font-size: var(--ui-text-xs);
    font-weight: 500;
  }

  .hold {
    position: absolute;
    right: 8px;
    bottom: 8px;
    height: 22px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: rgb(0 0 0 / 0.65);
    color: #fff;
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .note {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px 18px;
  }

  .note-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .note-agent {
    color: var(--ui-text);
    font-size: var(--ui-text-md);
    font-weight: 600;
  }

  .note-meta {
    margin-left: auto;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    font-variant-numeric: tabular-nums;
  }

  .note-body {
    max-height: clamp(160px, calc(var(--deck-preview-max-h, 9999px) + 60px), 360px);
    overflow-y: auto;
    color: var(--ui-text);
    font-size: 13.5px;
    line-height: 1.65;
    overflow-wrap: anywhere;
    user-select: text;
    cursor: text;
  }

  .article :global(p) {
    margin: 0 0 10px;
  }

  .article :global(p:last-child) {
    margin-bottom: 0;
  }

  .article :global(h3),
  .article :global(h4),
  .article :global(h5) {
    margin: 14px 0 6px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .article :global(h3:first-child),
  .article :global(h4:first-child),
  .article :global(h5:first-child) {
    margin-top: 0;
  }

  .article :global(ul),
  .article :global(ol) {
    margin: 6px 0 10px;
    padding-left: 20px;
  }

  .article :global(a) {
    color: var(--ui-accent);
    text-decoration: none;
  }

  .article :global(a:hover) {
    text-decoration: underline;
  }

  .article :global(code) {
    padding: 1px 5px;
    border-radius: 4px;
    background: var(--ui-input);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
  }

  .article :global(pre) {
    margin: 10px 0;
    padding: 10px 12px;
    border-radius: 8px;
    background: var(--ui-panel);
    border: 1px solid var(--ui-divider);
    overflow-x: auto;
  }

  .article :global(pre code) {
    padding: 0;
    background: none;
  }

  .article :global(blockquote) {
    margin: 10px 0;
    padding: 4px 12px;
    color: var(--ui-text-2);
  }

  .article :global(img),
  .article :global(video) {
    display: block;
    max-width: 100%;
    max-height: 300px;
    margin: 10px 0;
    border-radius: 10px;
    border: 1px solid var(--ui-divider);
    object-fit: contain;
    background: var(--ui-panel);
  }

  .note-files {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 12px 0 0;
    border-top: 1px solid var(--ui-divider);
    list-style: none;
    color: var(--ui-text-2);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
  }

  .note-files li {
    max-width: 100%;
    overflow: hidden;
    padding: 3px 8px;
    border: 1px solid var(--ui-divider);
    border-radius: 6px;
    background: var(--ui-panel);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .note-more {
    color: var(--ui-text-3);
    font-family: inherit;
    font-weight: 500;
  }

  .tweak-fab {
    position: absolute;
    top: 50%;
    right: -14px;
    z-index: 3;
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 2px 10px rgb(0 0 0 / 0.16), 0 0 0 1px var(--ui-divider);
    cursor: pointer;
    transform: translateY(-50%);
    transition: background var(--ui-dur-fast) ease, box-shadow var(--ui-dur-fast) ease, transform var(--ui-dur-fast) ease;
  }

  .tweak-fab:hover {
    background: var(--ui-input);
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.2), 0 0 0 1px var(--ui-field-border-hover);
    transform: translateY(-50%) translateY(-1px);
  }

  .stamp {
    position: absolute;
    top: 40%;
    left: 50%;
    z-index: 4;
    padding: 6px 16px;
    border: 2px solid currentColor;
    border-radius: var(--ui-radius-md);
    background: rgb(0 0 0 / 0.7);
    font-weight: 700;
    pointer-events: none;
    text-transform: uppercase;
    transform: translateX(-50%);
  }

  .stamp[data-verdict='accept'] {
    color: #4ade80;
  }

  .stamp[data-verdict='discard'] {
    color: #f87171;
  }

  .stamp[data-verdict='edit'],
  .stamp[data-verdict='redo'] {
    color: var(--ui-accent);
  }

  .pager {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .pager.routes {
    position: absolute;
    bottom: 8px;
    left: 8px;
    padding: 2px 6px;
    border-radius: var(--ui-radius-sm);
    background: rgb(0 0 0 / 0.65);
    color: #fff;
  }

  .pager.variants {
    padding: 2px 0 0;
  }

  .pager button {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    cursor: pointer;
  }

  .stale {
    margin: 0;
    padding: 10px 14px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--ui-accent) 10%, var(--ui-panel));
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-accent) 35%, transparent);
    color: var(--ui-text);
    font-size: 13px;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-top: 4px;
  }

  .act {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 48px;
    border: 0;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    transition: background var(--ui-dur-fast) ease, box-shadow var(--ui-dur-fast) ease, color var(--ui-dur-fast) ease, opacity var(--ui-dur-fast) ease, transform var(--ui-dur-fast) ease;
  }

  .act:active {
    transform: scale(0.97);
  }

  .act.circle {
    flex: none;
    width: 48px;
    padding: 0;
    border-radius: 999px;
    background: var(--ui-panel);
    color: var(--ui-text-2);
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.1), 0 0 0 1px var(--ui-divider);
  }

  .act.circle:disabled {
    opacity: 0.4;
    cursor: default;
    transform: none;
  }

  .act.circle:hover:not(:disabled) {
    background: var(--ui-input);
    color: var(--ui-text);
    box-shadow: 0 4px 12px rgb(0 0 0 / 0.14), 0 0 0 1px var(--ui-field-border-hover);
    transform: translateY(-1px);
  }

  .act.circle.no:hover {
    background: color-mix(in srgb, var(--ui-red) 10%, var(--ui-panel));
    color: var(--ui-red);
    box-shadow: 0 4px 12px rgb(0 0 0 / 0.12), 0 0 0 1px color-mix(in srgb, var(--ui-red) 40%, transparent);
  }

  .act.primary {
    flex: 1;
    padding: 0 20px;
    border-radius: 999px;
    background: var(--ui-text);
    color: var(--ui-panel);
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.2);
    font-size: 14px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .act.primary:hover:not(:disabled) {
    opacity: 0.92;
    transform: translateY(-1px);
  }

  .act.primary:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .undo {
    align-self: center;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 10px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-full);
    background: var(--ui-panel);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  kbd {
    color: var(--ui-text-3);
    font: inherit;
  }

  .empty {
    display: flex;
    flex-direction: column;
    gap: 10px;
    align-items: center;
    padding: 56px 28px;
    border-radius: 20px;
    background: var(--ui-panel);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.08), 0 0 0 1px var(--ui-divider);
    text-align: center;
  }

  .empty strong {
    color: var(--ui-text);
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  .empty-hint {
    max-width: 300px;
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    line-height: 1.5;
  }

  .pixels {
    fill: var(--ui-accent);
    image-rendering: pixelated;
  }
</style>
