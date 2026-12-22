<script lang="ts">
  import { fly } from 'svelte/transition';
  import { canvasFrame } from '../page-effects';
  import X from '@lucide/svelte/icons/x';
  import { onMount } from 'svelte';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import { CardKind, Deck, Decision, KeyAct, actOfKey, allLabel, pullOf, type DeckCard, type DeckPort, type Outcome, type Settled } from '../../../packages/swipe-model/src';
  import { ToHost, ToView } from '../messages';
  import { markdown } from './ai-markdown';
  import { fromHost, toHost } from './host';
  import { swipe } from './swipe-state.svelte';

  type Props = { base: string; pageUrl: (card: DeckCard) => string | null; doing: string; onchange: (card: DeckCard, note: string) => void; onask: () => void; onclose: () => void; onroutines: () => void };

  let { base, pageUrl, doing, onchange, onask, onclose, onroutines }: Props = $props();

  const DESKTOP_WIDTH = 1280;
  const DESKTOP_HEIGHT = 800;
  const PHONE_WIDTH = 390;
  const PHONE_HEIGHT = 844;
  const SLIDE_MS = 200;
  const SLIDE_PX = 80;
  const TILT_DEG_PER_PX = 0.05;
  const MAX_SHOWN_FILES = 8;
  const STAMP_OF: Partial<Record<Decision, string>> = {
    [Decision.Yes]: 'Yes',
    [Decision.No]: 'No',
    [Decision.Change]: 'Change',
    [Decision.Later]: 'Later'
  };
  const KIND_WORDS: Record<CardKind, string> = {
    [CardKind.PageChange]: 'page changes',
    [CardKind.ContentChange]: 'content changes',
    [CardKind.AgentWork]: 'finished work',
    [CardKind.Problem]: 'problems',
    [CardKind.Outside]: 'messages',
    [CardKind.Offer]: 'questions'
  };

  let deck = $state<Deck | null>(null);
  let version = $state(0);
  let counter = 0;
  let shownSignature: string | null = null;
  let dx = $state(0);
  let dy = $state(0);
  let dragging = $state(false);
  let routeAt = $state(0);
  let menuOpen = $state(false);
  let changing = $state(false);
  let note = $state('');
  let after = $state(true);
  let phoneView = $state(false);
  let artifactW = $state(800);
  let artifactH = $state(400);
  let root: HTMLElement | undefined = $state();
  let origin = { x: 0, y: 0 };
  const waiting = new Map<string, (out: Outcome) => void>();

  const signature = (list: DeckCard[]): string => list.map((card) => `${card.id}:${card.members.join(',')}`).join('|');

  const asked = (message: (rid: string) => Parameters<typeof toHost>[0]): Promise<Outcome> => {
    const rid = `s${(counter += 1)}`;

    return new Promise((resolve) => {
      waiting.set(rid, resolve);
      toHost(message(rid));
    });
  };

  const port: DeckPort = {
    run: (card, decision: Settled) => asked((rid) => ({ kind: ToHost.SwipesRun, card, decision, rid })),
    revert: (card, decision: Settled) => asked((rid) => ({ kind: ToHost.SwipesRevert, card, decision, rid })),
    change: (card) => onchange(card, note)
  };

  const seen = <T,>(read: () => T): T => {
    void version;

    return read();
  };

  $effect(() => {
    const next = signature(swipe.cards);
    if (next === shownSignature) {
      return;
    }
    shownSignature = next;
    if (deck === null) {
      deck = new Deck(swipe.cards, port);
    } else {
      deck.sync(swipe.cards);
    }
    version += 1;
  });

  const top = $derived(seen(() => deck?.current() ?? null));
  const progress = $derived(seen(() => deck?.progress() ?? { done: 0, total: 0 }));
  const undoable = $derived(seen(() => deck?.canUndo() ?? false));
  const asking = $derived(seen(() => deck?.confirming() ?? false));
  const failure = $derived(seen(() => (top ? (deck?.failureOf(top.id) ?? null) : null)));
  const left = $derived(swipe.cards.length);
  const position = $derived(Math.min(progress.done + 1, progress.total));
  const routes = $derived(top?.preview.kind === CardKind.PageChange ? top.preview.routes : []);
  const route = $derived(routes[Math.min(routeAt, routes.length - 1)] ?? '/');
  const frameW = $derived(phoneView ? PHONE_WIDTH : DESKTOP_WIDTH);
  const frameH = $derived(phoneView ? PHONE_HEIGHT : DESKTOP_HEIGHT);
  const scale = $derived(Math.min(artifactW / frameW, artifactH / frameH));
  const slideMs = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SLIDE_MS;
  const pathOf = (url: string | null, at: string) => (url ? `${url.replace(/\/$/, '')}${at}` : null);
  const afterSrc = $derived(top ? pathOf(pageUrl(top), route) : null);
  const beforeSrc = $derived(pathOf(base, route));
  const pull = $derived(pullOf(dx, dy));
  const stamp = $derived(pull.decision ? STAMP_OF[pull.decision] : null);

  function decide(decision: Decision) {
    menuOpen = false;
    changing = false;
    after = true;
    deck?.decide(decision);
    routeAt = 0;
    dx = 0;
    dy = 0;
    version += 1;
  }

  function sendChange() {
    decide(Decision.Change);
    note = '';
  }

  function confirm() {
    deck?.confirm();
    version += 1;
  }

  async function undo() {
    await deck?.undo();
    version += 1;
  }

  const hush = (agent?: string, cardKind?: CardKind) => {
    menuOpen = false;
    toHost({ kind: ToHost.SwipesHush, agent, cardKind });
  };

  function keydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    const editing = target?.matches('input, textarea, [contenteditable="true"]') ?? false;
    const act = actOfKey({ key: event.key, meta: event.metaKey, ctrl: event.ctrlKey, alt: event.altKey, editing });
    if (act === null) {
      return;
    }
    event.preventDefault();
    if (act === KeyAct.Undo) {
      void undo();
    } else if (act === KeyAct.Confirm) {
      confirm();
    } else if (act === KeyAct.Cancel) {
      changing = false;
      deck?.cancel();
      version += 1;
    } else if (act === Decision.Change) {
      changing = true;
    } else {
      decide(act);
    }
  }

  function down(event: PointerEvent) {
    if ((event.target as HTMLElement).closest('button, a, video, .note-body, .mail')) {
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
    const decision = pull.decision;
    if (decision) {
      decide(decision);
    } else {
      dx = 0;
      dy = 0;
    }
  }

  const shift = $derived(`translate3d(${pull.x}px, ${pull.y}px, 0) rotate(${pull.x * TILT_DEG_PER_PX}deg)`);

  onMount(() => {
    root?.focus();
    fromHost((message) => {
      if (message.kind !== ToView.SwipesOutcome) {
        return;
      }
      const done = waiting.get(message.rid);
      waiting.delete(message.rid);
      done?.(message.ok ? { ok: true } : { ok: false, reason: message.reason ?? '' });
      version += 1;
    });
  });
</script>

<svelte:window onkeydown={keydown} />

<section class="deck" bind:this={root} tabindex="-1" role="group" aria-label="Swipes" data-testid="review-deck">
  <header class="head">
    <h2>Swipes</h2>
    {#if top}<span class="count" data-testid="review-count">{position} of {progress.total}</span>{/if}
    {#if undoable}<button type="button" class="undo" data-testid="review-undo" onclick={undo}>Undo <kbd>Z</kbd></button>{/if}
    <span class="grow"></span>
    <button type="button" class="quiet" data-testid="swipes-routines" onclick={onroutines}>Routines</button>
    <button type="button" class="close" aria-label="Close" data-testid="swipe-close" onclick={onclose}><X size={16} /></button>
  </header>
  {#if top}
    {#key top.id}
      <article class="card" class:dragging style:transform={shift} data-testid="review-card" data-kind={top.kind} in:fly={{ x: SLIDE_PX, duration: slideMs }} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
        <div class="card-head">
          <h4 class="card-title" title={top.title} data-testid="review-line">{top.title}</h4>
          <p class="card-why">
            <span>{top.agent}</span>
            <span aria-hidden="true">·</span>
            <span>{top.why}</span>
            {#if allLabel(top)}
              <span aria-hidden="true">·</span>
              <span data-testid="review-group">{allLabel(top)}</span>
            {/if}
          </p>
        </div>
        {#if top.preview.kind === CardKind.PageChange}
        <div class="toolbar">
          <div class="seg" role="group" aria-label="Version">
            <button type="button" class:on={!after} data-testid="review-hold" onclick={() => (after = false)}>Before</button>
            <button type="button" class:on={after} data-testid="review-which" onclick={() => (after = true)}>After</button>
          </div>
          <div class="seg" role="group" aria-label="Device">
            <button type="button" class:on={!phoneView} data-testid="review-desktop" onclick={() => (phoneView = false)}>Desktop</button>
            <button type="button" class:on={phoneView} data-testid="review-phone" onclick={() => (phoneView = true)}>Phone</button>
          </div>
          {#if routes.length > 1}
            <div class="pager" data-testid="review-routes">
              <button type="button" aria-label="Previous page" onclick={() => (routeAt = (routeAt + routes.length - 1) % routes.length)}><ChevronLeft size={12} /></button>
              <span>{route} · {routeAt + 1}/{routes.length}</span>
              <button type="button" aria-label="Next page" onclick={() => (routeAt = (routeAt + 1) % routes.length)}><ChevronRight size={12} /></button>
            </div>
          {/if}
        </div>
        {/if}
        <div class="artifact" bind:clientWidth={artifactW} bind:clientHeight={artifactH}>
          {#if top.preview.kind === CardKind.PageChange}
            <div class="frames" style:width="{frameW}px" style:height="{frameH}px" style:transform="translate(-50%, -50%) scale({scale})">
              {#if beforeSrc}<iframe {...canvasFrame} class="shot" class:hidden={after && Boolean(afterSrc)} title="Before" src={beforeSrc} tabindex="-1" data-testid="review-before"></iframe>{/if}
              {#if afterSrc}<iframe {...canvasFrame} class="shot" class:hidden={!after} title="After" src={afterSrc} tabindex="-1" data-testid="review-after"></iframe>{/if}
            </div>
          {:else if top.preview.kind === CardKind.Outside}
            <div class="sheet mail" data-testid="review-mail">
              <dl>
                <dt>To</dt>
                <dd>{top.preview.to}</dd>
                <dt>Subject</dt>
                <dd>{top.preview.subject}</dd>
              </dl>
              <div class="mail-body">{top.preview.body}</div>
            </div>
          {:else if top.preview.kind === CardKind.Problem}
            <div class="sheet" data-testid="review-problem">
              <div class="note-meta">{top.preview.screen}</div>
              <p class="problem">{top.preview.broke}</p>
              {#if top.preview.fix}
                <div class="fix"><span>Suggested fix</span>{top.preview.fix}</div>
              {/if}
            </div>
          {:else if top.preview.kind === CardKind.AgentWork}
            <div class="sheet" data-testid="review-note-card">
              <div class="note-body article">{@html markdown(top.preview.summary)}</div>
              <ul class="note-files">
                {#each top.preview.pages.slice(0, MAX_SHOWN_FILES) as page}<li>{page}</li>{/each}
                <li class="note-more">{top.preview.files} {top.preview.files === 1 ? 'file' : 'files'}</li>
                {#if top.preview.checks}<li class="note-more">{top.preview.checks.passed} of {top.preview.checks.total} checks pass</li>{/if}
              </ul>
            </div>
          {:else if top.preview.kind === CardKind.Offer}
            <div class="sheet" data-testid="review-offer">
              <p class="problem">{top.preview.summary}</p>
              <ul class="note-files">
                {#each top.preview.findings as finding}<li>{finding}</li>{/each}
              </ul>
            </div>
          {:else}
            <div class="sheet" data-testid="review-content">
              <div class="note-meta">{top.preview.entry}</div>
              {#each top.preview.fields as field}
                <div class="field"><span>{field.label}</span><s>{field.before}</s><b>{field.after}</b></div>
              {/each}
            </div>
          {/if}
        </div>
        {#if stamp}<span class="stamp" data-decision={pull.decision}>{stamp}</span>{/if}
      </article>
    {/key}
    {#if failure}
      <p class="stale" role="alert" data-testid="review-failure">{failure}</p>
    {/if}
    <div class="actions">
      {#if changing}
        <!-- svelte-ignore a11y_autofocus -->
        <input class="change-field" placeholder="What should change?" autofocus bind:value={note} data-testid="review-change-field" onkeydown={(event) => (event.key === 'Enter' ? sendChange() : event.key === 'Escape' ? ((changing = false), event.stopPropagation()) : undefined)} />
        <button type="button" class="act pill" onclick={() => (changing = false)}>Cancel</button>
        <button type="button" class="act primary" data-testid="review-change-send" onclick={sendChange}>Send to {top.agent}</button>
      {:else}
        <button type="button" class="act pill" title="No (←)" data-testid="review-discard" onclick={() => decide(Decision.No)}>No</button>
        <button type="button" class="act pill" title="Later (↓)" data-testid="review-later" disabled={left < 2} onclick={() => decide(Decision.Later)}>Later</button>
        <button type="button" class="act pill" title="Change it (↑)" data-testid="review-edit" onclick={() => (changing = true)}>Change</button>
        <div class="more">
          <button type="button" class="act circle" aria-label="More" aria-expanded={menuOpen} data-testid="review-more" onclick={() => (menuOpen = !menuOpen)}><Ellipsis size={16} aria-hidden="true" /></button>
          {#if menuOpen}
            <div class="menu" role="menu">
              <button type="button" role="menuitem" data-testid="swipe-hush" onclick={() => hush(top.agent)}>Hush {top.agent}</button>
              <button type="button" role="menuitem" onclick={() => hush(undefined, top.kind)}>Hush {KIND_WORDS[top.kind]}</button>
            </div>
          {/if}
        </div>
        <span class="grow"></span>
        {#if asking}
          <button type="button" class="act primary" data-testid="review-confirm" onclick={confirm}>Sure? {top.yesLabel}</button>
        {:else}
          <button type="button" class="act primary" title="Yes (→)" data-testid="review-accept" onclick={() => decide(Decision.Yes)}>{top.yesLabel}</button>
        {/if}
      {/if}
    </div>
  {:else}
    <div class="empty" data-testid="review-empty">
      <p>{doing}</p>
      <button type="button" class="act primary" data-testid="review-ask" onclick={onask}>Ask an agent</button>
    </div>
  {/if}
</section>

<style>
  .deck {
    display: flex;
    flex-direction: column;
    gap: 14px;
    height: 100%;
    padding: 0 28px 24px;
    outline: none;
    user-select: none;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 52px;
  }

  h2 {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .count {
    color: var(--ui-text-2);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .grow {
    flex: 1;
  }

  .quiet,
  .undo {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .quiet:hover,
  .undo:hover {
    color: var(--ui-text);
  }

  kbd {
    color: var(--ui-text-3);
    font: inherit;
  }

  .close {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ui-text) 6%, transparent);
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .card {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
    touch-action: none;
    cursor: grab;
  }

  .card.dragging {
    cursor: grabbing;
  }

  .card-head {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .card-title {
    margin: 0;
    color: var(--ui-text);
    font-size: 20px;
    font-weight: 650;
    line-height: 1.25;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
  }

  .card-why {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    color: var(--ui-text-2);
    font-size: 13px;
    line-height: 1.5;
  }

  .artifact {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    border-radius: 14px;
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider);
  }

  .frames {
    position: absolute;
    top: 50%;
    left: 50%;
    transform-origin: 50% 50%;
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

  .toolbar {
    display: flex;
    gap: 8px;
  }

  .seg {
    display: inline-flex;
    padding: 2px;
    border-radius: 999px;
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider);
  }

  .seg button {
    padding: 3px 10px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .seg button.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .pager {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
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

  .sheet {
    display: flex;
    flex-direction: column;
    gap: 14px;
    height: 100%;
    padding: 24px 28px;
    overflow-y: auto;
    user-select: text;
    cursor: text;
  }

  .mail dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 6px 14px;
    margin: 0;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: 13px;
  }

  .mail dt {
    color: var(--ui-text-3);
  }

  .mail dd {
    margin: 0;
    color: var(--ui-text);
    overflow-wrap: anywhere;
  }

  .mail-body {
    color: var(--ui-text);
    font-size: 14px;
    line-height: 1.65;
    white-space: pre-wrap;
  }

  .note-meta {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .problem {
    margin: 0;
    color: var(--ui-text);
    font-size: 16px;
    line-height: 1.5;
  }

  .fix {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--ui-input);
    color: var(--ui-text);
    font-size: 13px;
    line-height: 1.5;
  }

  .fix span {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .note-body {
    color: var(--ui-text);
    font-size: 14px;
    line-height: 1.65;
    overflow-wrap: anywhere;
  }

  .article :global(p) {
    margin: 0 0 10px;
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

  .note-files {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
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
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .note-more {
    color: var(--ui-text-3);
    font-family: inherit;
  }

  .field {
    display: grid;
    gap: 2px;
    font-size: 13px;
  }

  .field span {
    color: var(--ui-text-3);
  }

  .field s {
    color: var(--ui-text-2);
  }

  .field b {
    color: var(--ui-text);
    font-weight: 500;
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

  .stamp[data-decision='yes'] {
    color: #4ade80;
  }

  .stamp[data-decision='no'] {
    color: #f87171;
  }

  .stamp[data-decision='change'],
  .stamp[data-decision='later'] {
    color: var(--ui-accent);
  }

  .stale {
    margin: 0;
    padding: 10px 14px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--ui-accent) 10%, var(--ui-panel));
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-accent) 35%, transparent);
    color: var(--ui-text);
    font-size: 13px;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .act {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 44px;
    border: 0;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    transition: background var(--ui-dur-fast) ease, opacity var(--ui-dur-fast) ease;
  }

  .act.pill,
  .act.circle {
    flex: none;
    padding: 0 18px;
    border-radius: 999px;
    background: var(--ui-panel);
    color: var(--ui-text);
    box-shadow: 0 0 0 1px var(--ui-divider);
    font-size: 14px;
  }

  .act.circle {
    width: 44px;
    padding: 0;
    color: var(--ui-text-2);
  }

  .act.pill:hover:not(:disabled),
  .act.circle:hover {
    background: var(--ui-input);
  }

  .act.pill:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .act.primary {
    padding: 0 24px;
    border-radius: 999px;
    background: var(--ui-accent-solid, var(--ui-accent));
    color: #fff;
    font-size: 14px;
    letter-spacing: -0.01em;
  }

  .act.primary:hover {
    opacity: 0.92;
  }

  .change-field {
    flex: 1;
    height: 44px;
    padding: 0 16px;
    border: 0;
    border-radius: 999px;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: 14px;
    box-shadow: 0 0 0 1px var(--ui-divider);
    outline: none;
  }

  .more {
    position: relative;
  }

  .menu {
    position: absolute;
    left: 0;
    bottom: calc(100% + 8px);
    z-index: 6;
    display: flex;
    flex-direction: column;
    min-width: 180px;
    padding: 4px;
    border-radius: 12px;
    background: var(--ui-panel);
    box-shadow: 0 10px 30px rgb(0 0 0 / 0.25), 0 0 0 1px var(--ui-divider);
  }

  .menu button {
    padding: 8px 10px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
  }

  .menu button:hover {
    background: var(--ui-input);
  }

  .empty {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
  }

  .empty p {
    margin: 0;
    color: var(--ui-text-2);
    font-size: 15px;
  }
</style>
