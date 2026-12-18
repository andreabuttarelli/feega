<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import PenLine from '@lucide/svelte/icons/pen-line';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import X from '@lucide/svelte/icons/x';
  import AgentAvatar from './AgentAvatar.svelte';
  import { Badge } from './agent-badge';
  import { DRAG_COMMIT_PX, VERDICT_OF_KEY, Verdict, filesOf, verdictOfDrag, type DeckCard, type DeckTake } from './review-deck';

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
  const TURN_ACTIONS = new Set([Verdict.Edit, Verdict.Redo]);

  let decisions = $state.raw<Decision[]>([]);
  let parked = $state<string[]>([]);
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
  const waiting = $derived([...open.filter((card) => card.takes.some((s) => s.proposal.id === focus)), ...open.filter((card) => !card.takes.some((s) => s.proposal.id === focus))]);
  const top = $derived(waiting[0]);
  const take = $derived(top ? top.takes[Math.min(variantAt, top.takes.length - 1)] : null);
  const route = $derived(take ? take.shape.routes[Math.min(routeAt, take.shape.routes.length - 1)] : '/');
  const scale = $derived(previewW / DESKTOP_WIDTH);
  const pathOf = (url: string | null, at: string) => (url ? `${url.replace(/\/$/, '')}${at}` : null);
  const afterSrc = $derived(take ? pathOf(variantUrl(take.proposal.variant), route) : null);
  const beforeSrc = $derived(pathOf(base, route));
  const lead = $derived(decisions.at(-1));

  function commit(decision: Decision) {
    clearTimeout(decision.timer);
    decisions = decisions.filter((d) => d !== decision);
    ondecide(decision.verdict, decision.take, decision.card);
  }

  function decide(verdict: Verdict) {
    if (!top || !take || flung) {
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
    } else if (event.key === 'b') {
      holdBefore = true;
    }
  }

  const keyup = (event: KeyboardEvent) => (event.key === 'b' ? (holdBefore = false) : undefined);

  function down(event: PointerEvent) {
    if ((event.target as HTMLElement).closest('button')) {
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

    return `translate3d(0, ${index * 8}px, 0) scale(${1 - index * 0.04})`;
  };

  const hint = $derived(verdictOfDrag(dx, dy) ?? (dragging ? null : flung));

  onMount(() => root?.focus());
  onDestroy(() => decisions.forEach(commit));
</script>

<section class="deck" bind:this={root} tabindex="-1" role="group" aria-label="Review" data-testid="review-deck" onkeydown={keydown} onkeyup={keyup}>
  <header class="head">
    <h3>Overview</h3>
    {#if waiting.length > 0}<span class="count" data-testid="review-count">{waiting.length}</span>{/if}
  </header>
  {#if top && take}
    <div class="stack">
      {#each waiting.slice(0, STACK_SHOWN).toReversed() as card, reversed (card.key)}
        {@const index = Math.min(waiting.length, STACK_SHOWN) - 1 - reversed}
        <article class="card" class:front={index === 0} class:dragging class:settling={!dragging} style:transform={shiftOf(index)} style:z-index={STACK_SHOWN - index} data-testid="review-card" data-proposal={card.takes[0].proposal.id} onpointerdown={index === 0 ? down : undefined} onpointermove={index === 0 ? move : undefined} onpointerup={index === 0 ? up : undefined} onpointercancel={index === 0 ? up : undefined}>
          {#if index === 0}
            <div class="preview" bind:clientWidth={previewW}>
              <div class="frames" style:width="{DESKTOP_WIDTH}px" style:height="{DESKTOP_HEIGHT}px" style:transform="scale({scale})">
                {#if beforeSrc}<iframe class="shot" title="Before" src={beforeSrc} tabindex="-1" data-testid="review-before"></iframe>{/if}
                {#if afterSrc}<iframe class="shot" class:hidden={holdBefore} title="After" src={afterSrc} tabindex="-1" data-testid="review-after"></iframe>{/if}
              </div>
              <span class="tag" data-testid="review-which">{holdBefore ? 'Before' : 'After'}</span>
              {#if hint}<span class="stamp" data-verdict={hint}>{hint === Verdict.Accept ? 'Accept' : hint === Verdict.Discard ? 'Discard' : hint === Verdict.Edit ? 'Tweak' : 'Another'}</span>{/if}
              <button type="button" class="hold" aria-label="Hold to see before" data-testid="review-hold" onpointerdown={() => (holdBefore = true)} onpointerup={() => (holdBefore = false)} onpointerleave={() => (holdBefore = false)}>Hold for before</button>
              {#if take.shape.routes.length > 1}
                <div class="pager routes" data-testid="review-routes">
                  <button type="button" aria-label="Previous page" onclick={() => (routeAt = (routeAt + take.shape.routes.length - 1) % take.shape.routes.length)}><ChevronLeft size={12} /></button>
                  <span>{route} · {routeAt + 1}/{take.shape.routes.length}</span>
                  <button type="button" aria-label="Next page" onclick={() => (routeAt = (routeAt + 1) % take.shape.routes.length)}><ChevronRight size={12} /></button>
                </div>
              {/if}
            </div>
            <div class="meta">
              <AgentAvatar seed={take.proposal.agent} provider={take.proposal.agent} label={take.proposal.agent} size={22} badge={Badge.Hidden} />
              <div class="text">
                <span class="line" data-testid="review-line">{take.proposal.line}</span>
                <span class="sub">{take.proposal.agent} · {route}{#if take.run?.pr} · <a href={take.run.pr.url} data-testid="review-pr">PR #{take.run.pr.number}</a>{:else if take.run} · <a href={CONNECT_GITHUB_URL} data-testid="review-connect">connect GitHub to get PRs</a>{/if}</span>
              </div>
              <span class="files" data-testid="review-files">{filesOf(card)} {filesOf(card) === 1 ? 'file' : 'files'}</span>
            </div>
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
    <div class="actions">
      <button type="button" class="act no" title="Discard (←)" aria-label="Discard" data-testid="review-discard" onclick={() => decide(Verdict.Discard)}><X size={16} /></button>
      <button type="button" class="act" title="Ask for another version (↓)" aria-label="Another version" data-testid="review-redo" onclick={() => decide(Verdict.Redo)}><RefreshCw size={14} /></button>
      <button type="button" class="act" title="Open in editor (↑)" aria-label="Tweak by hand" data-testid="review-edit" onclick={() => decide(Verdict.Edit)}><PenLine size={14} /></button>
      <button type="button" class="act yes" title="Accept (→)" aria-label="Accept" data-testid="review-accept" onclick={() => decide(Verdict.Accept)}><Check size={16} /></button>
    </div>
  {:else}
    <div class="empty" data-testid="review-empty">
      <svg class="pixels" viewBox="0 0 8 8" width="40" height="40" shape-rendering="crispEdges" aria-hidden="true" data-testid="review-empty-icon">
        {#each EMPTY_PIXELS as [px, py]}<rect x={px} y={py} width="1" height="1" />{/each}
      </svg>
      <strong>Nothing new right now</strong>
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
    gap: var(--ui-space-3);
    padding: var(--ui-space-3) var(--ui-space-4);
    outline: none;
    user-select: none;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  h3 {
    margin: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
  }

  .count {
    min-width: 16px;
    padding: 0 5px;
    border-radius: 8px;
    background: var(--ui-accent);
    color: #fff;
    font-size: var(--ui-text-xs);
    text-align: center;
  }

  .stack {
    position: relative;
    height: var(--deck-stack-height, 330px);
  }

  .card {
    position: absolute;
    inset: 0 0 auto;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 8px 24px rgb(0 0 0 / 0.25);
    touch-action: none;
    will-change: transform;
  }

  .card:not(.front) {
    bottom: 0;
  }

  .card.front {
    cursor: grab;
  }

  .card.dragging {
    cursor: grabbing;
  }

  .card.settling {
    transition: transform 380ms cubic-bezier(0.16, 1.02, 0.3, 1);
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
    top: 6px;
    left: 6px;
    padding: 1px 6px;
    border-radius: var(--ui-radius-sm);
    background: rgb(0 0 0 / 0.6);
    color: #fff;
    font-size: var(--ui-text-xs);
  }

  .hold {
    position: absolute;
    right: 6px;
    bottom: 6px;
    height: 20px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: rgb(0 0 0 / 0.6);
    color: #fff;
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .stamp {
    position: absolute;
    top: 38%;
    left: 50%;
    padding: 4px 14px;
    border: 2px solid currentColor;
    border-radius: var(--ui-radius-md);
    background: rgb(0 0 0 / 0.55);
    font-weight: 700;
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

  .meta {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .line {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sub,
  .files {
    overflow: hidden;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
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
    bottom: 6px;
    left: 6px;
    padding: 1px 4px;
    border-radius: var(--ui-radius-sm);
    background: rgb(0 0 0 / 0.6);
    color: #fff;
  }

  .pager.variants {
    padding: 0 0 8px;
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

  .actions {
    display: flex;
    justify-content: center;
    gap: 10px;
  }

  .act {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: 1px solid var(--ui-divider);
    border-radius: 50%;
    background: var(--ui-panel);
    color: var(--ui-text);
    cursor: pointer;
  }

  .act.yes {
    border-color: #4ade80;
    color: #4ade80;
  }

  .act.no {
    border-color: #f87171;
    color: #f87171;
  }

  .undo {
    align-self: center;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 22px;
    padding: 0 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    color: var(--ui-text-2, var(--ui-text));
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
    gap: 4px;
    align-items: center;
    padding: var(--ui-space-4) 0;
    text-align: center;
  }

  .pixels {
    fill: var(--ui-accent);
    image-rendering: pixelated;
  }
</style>
