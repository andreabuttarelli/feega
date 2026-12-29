<script lang="ts">
  import { onMount } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import { CardKind, Deck, Decision, KeyAct, StageAct, pullOf, stageAct, type DeckCard, type DeckPort, type Outcome, type PageBox, type Settled } from '../../../packages/swipe-model/src';
  import { canvasFrame } from '../page-effects';
  import { type FileDiff } from '../messages';
  import DiffView from './DiffView.svelte';
  import { ToHost, ToView } from '../messages';
  import { NeverWhere } from '../never-again/never-again';
  import { fromHost, toHost } from './host';
  import SwipeCard from './SwipeCard.svelte';
  import { Tone, Verdict, type CardView, type Chip } from './swipe-card';
  import { swipe } from './swipe-state.svelte';

  type Props = { base: string; project: string; pageUrl: (card: DeckCard) => string | null; doing: string; onchange: (card: DeckCard, note: string) => void; onask: () => void; onclose: () => void };

  let { base, project, pageUrl, doing, onchange, onask, onclose }: Props = $props();

  const PAGE_W = 1280;
  const PAGE_H = 800;
  const PHONE_W = 390;
  const PHONE_H = 844;
  const FLIGHT_MS = 280;
  const LONG_PRESS_MS = 500;
  const DRAG_START_PX = 4;
  const TILT_DEG_PER_PX = 0.05;
  const BEHIND_CARDS = 2;
  const MAX_FINDINGS = 3;
  const MAX_THUMBS = 2;
  const LIGHTBOX_FILL = 0.9;
  const AGENT_COLORS = ['#ff5100', '#2f6bff'];

  const TAG_OF: Record<CardKind, string> = {
    [CardKind.PageChange]: 'page change',
    [CardKind.ContentChange]: 'content',
    [CardKind.AgentWork]: 'finished work',
    [CardKind.Problem]: 'problem',
    [CardKind.Outside]: 'message',
    [CardKind.Offer]: 'question',
    [CardKind.Choice]: 'choice'
  };
  const KIND_WORDS: Record<CardKind, string> = {
    [CardKind.PageChange]: 'page changes',
    [CardKind.ContentChange]: 'content changes',
    [CardKind.AgentWork]: 'finished work',
    [CardKind.Problem]: 'problems',
    [CardKind.Outside]: 'messages',
    [CardKind.Offer]: 'questions',
    [CardKind.Choice]: 'choices'
  };

  let deck = $state<Deck | null>(null);
  let version = $state(0);
  let counter = 0;
  let shownSignature: string | null = null;
  let dx = $state(0);
  let dy = $state(0);
  let dragging = $state(false);
  let flying = $state<Verdict | null>(null);
  let menuAt = $state<{ x: number; y: number } | null>(null);
  let changing = $state(false);
  let note = $state('');
  let filesOpen = $state(false);
  let zoomed = $state(false);
  let after = $state(true);
  let phoneView = $state(false);
  let winW = $state(1280);
  let winH = $state(800);
  let root: HTMLElement | undefined = $state();
  let origin = { x: 0, y: 0 };
  let pressed = false;
  let wasDragged = false;
  let held = $state(false);
  let details = $state(false);
  let pressTimer: ReturnType<typeof setTimeout> | null = null;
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
  const behind = $derived(seen(() => deck?.upNext().slice(0, BEHIND_CARDS) ?? []));
  const progress = $derived(seen(() => deck?.progress() ?? { done: 0, total: 0 }));
  const undoable = $derived(seen(() => deck?.canUndo() ?? false));
  const asking = $derived(seen(() => deck?.confirming() ?? false));
  const failure = $derived(seen(() => (top ? (deck?.failureOf(top.id) ?? null) : null)));
  const pull = $derived(pullOf(dx, dy));
  const shift = $derived(dragging || dx || dy ? `translate3d(${pull.x}px, ${pull.y}px, 0) rotate(${pull.x * TILT_DEG_PER_PX}deg)` : null);
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pathOf = (url: string | null, at: string) => (url ? `${url.replace(/\/$/, '')}${at}` : null);
  const colorOf = (agent: string) => AGENT_COLORS[[...agent].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AGENT_COLORS.length];
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const differs = (text: string | undefined, card: DeckCard) => (text && text.trim().toLowerCase() !== card.title.trim().toLowerCase() ? text : undefined);

  const chipsOf = (card: DeckCard): Chip[] => {
    const preview = card.preview;
    const chips: Chip[] = [];

    if (preview.kind === CardKind.PageChange && preview.files > 0) {
      chips.push({ label: plural(preview.files, 'file'), tone: Tone.Blue });
    }
    if (preview.kind === CardKind.ContentChange) {
      chips.push({ label: plural(preview.fields.length, 'field'), tone: Tone.Blue });
    }
    if (preview.kind === CardKind.AgentWork && preview.files > 0) {
      chips.push({ label: plural(preview.files, 'file'), tone: Tone.Blue });
    }
    if (preview.kind === CardKind.AgentWork && preview.checks) {
      chips.push({ label: `${preview.checks.passed} of ${preview.checks.total} checks`, tone: preview.checks.passed < preview.checks.total ? Tone.Orange : Tone.Blue });
    }
    if (preview.kind === CardKind.Problem && card.members.length > 1) {
      chips.push({ label: plural(card.members.length, 'error'), tone: Tone.Orange });
    }
    if (preview.kind === CardKind.Offer && preview.findings.length > 0) {
      chips.push({ label: plural(preview.findings.length, 'finding'), tone: Tone.Blue });
    }

    return chips;
  };

  const routeOf = (card: DeckCard): string | null => {
    const preview = card.preview;

    if (preview.kind === CardKind.PageChange) {
      return preview.route;
    }
    if (preview.kind === CardKind.Problem) {
      return preview.route ?? (preview.screen.startsWith('/') ? preview.screen : null);
    }

    return null;
  };

  const pagesOf = (card: DeckCard): string[] => {
    const preview = card.preview;

    if (preview.kind === CardKind.AgentWork) {
      return preview.pages;
    }
    if (preview.kind === CardKind.Offer && preview.routes) {
      return [...new Set(preview.routes.filter(Boolean))];
    }

    const route = routeOf(card);

    return route ? [route] : [];
  };

  const whereOf = (card: DeckCard): string | undefined => {
    const preview = card.preview;

    return routeOf(card) ?? (preview.kind === CardKind.ContentChange ? preview.entry : preview.kind === CardKind.AgentWork ? preview.pages[0] : preview.kind === CardKind.Outside ? preview.to : preview.kind === CardKind.Problem ? differs(preview.screen, card) : undefined);
  };

  const summaryOf = (card: DeckCard): string | undefined => {
    const preview = card.preview;

    if (preview.kind === CardKind.Problem) {
      return differs(preview.broke, card) ?? (preview.fix ? preview.fix : undefined);
    }
    if (preview.kind === CardKind.AgentWork) {
      return differs(preview.summary, card);
    }
    if (preview.kind === CardKind.Offer) {
      return differs(preview.summary, card);
    }

    return undefined;
  };

  const fileOf = (card: DeckCard): string | undefined => {
    const preview = card.preview;

    return preview.kind === CardKind.ContentChange ? preview.entry : undefined;
  };

  const viewOf = (card: DeckCard): CardView => {
    const preview = card.preview;
    const field = preview.kind === CardKind.ContentChange ? preview.fields[0] : undefined;

    return {
      project,
      brief: preview.kind === CardKind.PageChange || preview.kind === CardKind.ContentChange ? preview.brief : undefined,
      color: colorOf(card.agent),
      agent: card.agent,
      title: card.title,
      chips: chipsOf(card),
      meta: [card.agent, card.why],
      pr: whereOf(card),
      tag: TAG_OF[card.kind],
      summary: summaryOf(card),
      before: field?.before ? field.before : undefined,
      after: field?.after ? field.after : undefined,
      file: fileOf(card),
      progress: Math.round(((progress.done + 1) / Math.max(progress.total, 1)) * 100),
      left: Math.max(progress.total - progress.done, 0)
    };
  };

  const boxOf = (card: DeckCard): PageBox | null => (card.preview.kind === CardKind.Problem ? (card.preview.box ?? null) : null);

  const fit = (node: HTMLElement, box: PageBox | null) => {
    const apply = () => {
      const scale = node.clientWidth / PAGE_W;
      const full = PAGE_H * scale;
      const tall = Math.max(PAGE_H, node.clientHeight / scale);
      const centred = box ? (box.y + box.h / 2) * full - node.clientHeight / 2 : 0;
      const shift = -Math.min(Math.max(centred, 0), Math.max(tall * scale - node.clientHeight, 0));
      node.style.setProperty('--tall', `${tall}px`);
      node.style.setProperty('--scale', String(scale));
      node.style.setProperty('--shift', `${shift}px`);
      node.style.setProperty('--full', `${full}px`);
    };
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    apply();

    return { destroy: () => observer.disconnect() };
  };

  const topAfter = $derived(top ? (top.kind === CardKind.PageChange ? pathOf(pageUrl(top), routeOf(top) ?? '/') : null) : null);
  const lightW = $derived(phoneView ? PHONE_W : PAGE_W);
  const lightH = $derived(phoneView ? PHONE_H : PAGE_H);
  const lightScale = $derived(Math.min((winW * LIGHTBOX_FILL) / lightW, (winH * LIGHTBOX_FILL) / lightH));

  function decide(decision: Decision) {
    if (flying || !top) {
      return;
    }

    menuAt = null;
    changing = false;
    filesOpen = false;
    details = false;
    const verdict = decision === Decision.Yes ? Verdict.Apply : decision === Decision.Change ? null : Verdict.Skip;
    const land = () => {
      flying = null;
      dx = 0;
      dy = 0;
      deck?.decide(decision);
      version += 1;
    };

    if (!verdict || reduced) {
      land();
      return;
    }

    flying = verdict;
    setTimeout(land, FLIGHT_MS);
  }

  function sendChange() {
    decide(Decision.Change);
    note = '';
  }

  function neverAgain() {
    if (flying || !top) {
      return;
    }

    toHost({ kind: ToHost.NeverAgainAdd, text: top.title, where: NeverWhere.Card });
    decide(Decision.No);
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
    menuAt = null;
    toHost({ kind: ToHost.SwipesHush, agent, cardKind });
  };

  function keydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null;
    const editing = target?.matches('input, textarea, [contenteditable="true"]') ?? false;
    const onButton = target?.matches('button') && (event.key === 'Enter' || event.key === ' ');
    const act = stageAct({ key: event.key, meta: event.metaKey, ctrl: event.ctrlKey, alt: event.altKey, editing }, { asking });
    if (act === null || onButton) {
      return;
    }
    event.preventDefault();
    if (act === KeyAct.Undo) {
      void undo();
    } else if (act === StageAct.Confirm) {
      confirm();
    } else if (act === StageAct.HoldNow) {
      held = true;
    } else if (act === StageAct.Details) {
      details = !details;
    } else if (act === StageAct.Close) {
      escape();
    } else if (act === Decision.Change) {
      changing = true;
    } else {
      decide(act);
    }
  }

  function keepKeys(event: MouseEvent) {
    if ((event.target as HTMLElement).closest('button')) {
      event.preventDefault();
    }
  }

  function keyup(event: KeyboardEvent) {
    if (event.key === ' ') {
      held = false;
    }
  }

  function escape() {
    if (!zoomed && !changing && !menuAt && !asking) {
      onclose();
      return;
    }
    zoomed = false;
    changing = false;
    menuAt = null;
    deck?.cancel();
    version += 1;
  }

  const faceMenu = (event: MouseEvent) => {
    event.preventDefault();
    menuAt = { x: event.clientX, y: event.clientY };
  };

  function down(event: PointerEvent) {
    const target = event.target as HTMLElement;

    if (target.closest('[data-testid=review-face]')) {
      pressTimer = setTimeout(() => (menuAt = { x: event.clientX, y: event.clientY }), LONG_PRESS_MS);
    }
    if (event.button !== 0 || target.closest('button:not(.thumb), a, input, textarea, .scroll, .details, [data-testid=review-face]')) {
      return;
    }

    pressed = true;
    wasDragged = false;
    origin = { x: event.clientX, y: event.clientY };
  }

  function move(event: PointerEvent) {
    if (!pressed) {
      return;
    }
    const moved = { x: event.clientX - origin.x, y: event.clientY - origin.y };
    if (!dragging && Math.hypot(moved.x, moved.y) < DRAG_START_PX) {
      return;
    }
    if (!dragging) {
      dragging = true;
      wasDragged = true;
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    }
    dx = moved.x;
    dy = moved.y;
  }

  function up() {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
    pressed = false;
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

  function swallow(event: MouseEvent) {
    if (wasDragged) {
      event.stopPropagation();
      wasDragged = false;
    }
  }

  const drag = $derived(dragging && pull.decision === Decision.Yes ? Verdict.Apply : dragging && pull.decision === Decision.No ? Verdict.Skip : null);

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

<svelte:window onkeydown={keydown} onkeyup={keyup} bind:innerWidth={winW} bind:innerHeight={winH} />

<section class="deck-stage" bind:this={root} tabindex="-1" role="group" aria-label="Swipes" data-testid="review-deck" onmousedown={keepKeys}>
  {#if undoable}<button type="button" class="undo" data-testid="review-undo" onclick={undo}>Undo</button>{/if}
  <button type="button" class="close" aria-label="Close" data-testid="swipe-close" onclick={onclose}><X size={16} /></button>

  <div class="deck" class:short={!top} role="presentation" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onclickcapture={swallow}>
    {#if top}
      {#each behind as card, index (card.id)}
        <SwipeCard view={viewOf(card)} kind={card.kind} yes={card.yesLabel} slot={index + 1} inert />
      {/each}
      {#key top.id}
        <SwipeCard
          view={viewOf(top)}
          kind={top.kind}
          yes={asking ? `Sure? ${top.yesLabel}` : top.yesLabel}
          leaving={flying}
          preview={drag}
          {shift}
          drag={pull.x}
          {held}
          bind:details
          now={top.kind === CardKind.PageChange && topAfter ? before : null}
          onskip={() => decide(Decision.No)}
          onnever={neverAgain}
          onlater={() => decide(Decision.Later)}
          onapply={() => (asking ? confirm() : decide(Decision.Yes))}
          onchange={() => (changing = !changing)}
          onface={faceMenu}
          onfile={top.preview.kind === CardKind.AgentWork && top.preview.diffs?.length ? () => (filesOpen = !filesOpen) : undefined}
          note={changing ? changeField : top.preview.kind === CardKind.Outside ? mail : filesOpen && top.preview.kind === CardKind.AgentWork ? diffs : undefined}
          media={thumbs}
        />
      {/key}
    {:else}
      <SwipeCard view={{ project, color: '#ff5100', agent: '', title: '', chips: [], meta: [], progress: 0, left: 0 }} yes="" empty={{ line: doing, action: 'Ask an agent', onaction: onask }} />
      <span class="gone" data-testid="review-empty"></span>
    {/if}
  </div>

  {#if failure}<p class="stale" role="alert" data-testid="review-failure">{failure}</p>{/if}

  {#if menuAt && top}
    <div class="menu" role="menu" style:left="{menuAt.x}px" style:top="{menuAt.y}px">
      <button type="button" role="menuitem" data-testid="swipe-hush" onclick={() => hush(top.agent)}>Hush {top.agent}</button>
      <button type="button" role="menuitem" onclick={() => hush(undefined, top.kind)}>Hush {KIND_WORDS[top.kind]}</button>
    </div>
  {/if}

  {#if zoomed && top}
    {@const src = pathOf(base, routeOf(top) ?? '/')}
    <div class="zoom" role="presentation" data-testid="review-zoom" onclick={() => (zoomed = false)}>
      {#if top.kind === CardKind.PageChange}
        <div class="seg" role="presentation" onclick={(event) => event.stopPropagation()}>
          <button type="button" class:on={!after} data-testid="review-hold" onclick={() => (after = false)}>Before</button>
          <button type="button" class:on={after} data-testid="review-which" onclick={() => (after = true)}>After</button>
          <button type="button" class:on={!phoneView} onclick={() => (phoneView = false)}>Desktop</button>
          <button type="button" class:on={phoneView} onclick={() => (phoneView = true)}>Phone</button>
        </div>
      {/if}
      <div class="slot" style:width="{lightW * lightScale}px" style:height="{lightH * lightScale}px">
        <div class="big" style:width="{lightW}px" style:height="{lightH}px" style:transform="scale({lightScale})">
          {#if top.kind === CardKind.PageChange && after && topAfter}
            <iframe {...canvasFrame} title="After" src={topAfter} tabindex="-1" data-testid="review-after"></iframe>
          {:else if src}
            <iframe {...canvasFrame} title="Before" src={src} tabindex="-1" data-testid="review-before"></iframe>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</section>

{#snippet changeField()}
  <!-- svelte-ignore a11y_autofocus -->
  <textarea class="change-field" placeholder="What should change?" autofocus bind:value={note} data-testid="review-change-field" onkeydown={(event) => (event.key === 'Enter' && !event.shiftKey ? (event.preventDefault(), sendChange()) : event.key === 'Escape' ? ((changing = false), event.stopPropagation()) : undefined)}></textarea>
{/snippet}

{#snippet mail()}
  {#if top && top.preview.kind === CardKind.Outside}
    <div class="scroll mail" data-testid="review-mail">
      <p class="line"><span>To</span>{top.preview.to}</p>
      <p class="line"><span>Subject</span>{top.preview.subject}</p>
      <p class="body">{top.preview.body}</p>
    </div>
  {/if}
{/snippet}

{#snippet diffs()}
  {#if top && top.preview.kind === CardKind.AgentWork}
    <div class="scroll files">
      <DiffView diffs={(top.preview.diffs ?? []) as FileDiff[]} testid="review-diffs" />
    </div>
  {/if}
{/snippet}

{#snippet thumb(route: string, src: string | null, box: PageBox | null, testid = 'review-thumb')}
  {#if src}
    <button type="button" class="thumb" aria-label="Open {route}" data-testid={testid} use:fit={box} onclick={() => (zoomed = true)}>
      <iframe {...canvasFrame} title={route} {src} tabindex="-1" style:width="{PAGE_W}px" style:height="var(--tall, {PAGE_H}px)"></iframe>
      {#if box}
        <i class="box" style:left="{box.x * 100}%" style:top="calc(var(--shift) + var(--full) * {box.y})" style:width="{box.w * 100}%" style:height="calc(var(--full) * {box.h})"></i>
      {/if}
    </button>
  {/if}
{/snippet}

{#snippet before()}
  {#if top}
    {@const route = routeOf(top) ?? '/'}
    {@render thumb(route, pathOf(base, route), null, 'review-thumb-now')}
  {/if}
{/snippet}

{#snippet thumbs()}
  {#if top}
    {@const pages = pagesOf(top)}
    {#if top.preview.kind === CardKind.Offer}
      <ul class="findings">
        {#each top.preview.findings.slice(0, MAX_FINDINGS) as finding, index}
          <li>{finding}{#if top.preview.routes?.[index]}<em>{top.preview.routes[index]}</em>{/if}</li>
        {/each}
      </ul>
    {/if}
    {#if top.preview.kind === CardKind.PageChange}
      {@render thumb(pages[0] ?? '/', topAfter ?? pathOf(base, pages[0] ?? '/'), null)}
    {:else if top.preview.kind === CardKind.AgentWork}
      <div class="row">
        {#each pages.slice(0, MAX_THUMBS) as page}{@render thumb(page, pathOf(base, page), null)}{/each}
      </div>
    {:else if pages.length}
      {@render thumb(pages[0], pathOf(base, pages[0]), boxOf(top))}
    {/if}
  {/if}
{/snippet}

<style>
  .deck-stage {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 0;
    padding: 56px 16px 40px;
    outline: none;
    user-select: none;
  }

  .deck {
    position: relative;
    width: min(100%, 1080px);
    height: min(100%, 760px);
    touch-action: none;
    cursor: grab;
  }

  .deck.short {
    width: min(100%, 372px);
    height: auto;
  }

  .undo,
  .close {
    position: absolute;
    top: 20px;
    z-index: 5;
    border: 0;
    color: rgba(240, 238, 233, 0.5);
    font: inherit;
    cursor: pointer;
  }

  .undo {
    left: 24px;
    padding: 0;
    background: none;
    font-size: 13px;
    height: 28px;
  }

  .undo:hover {
    color: #f0eee9;
  }

  .close {
    right: 20px;
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
  }

  .gone {
    display: none;
  }

  .stale {
    position: absolute;
    bottom: 40px;
    margin: 0;
    color: #ff8a57;
    font-size: 13px;
  }

  .thumb {
    position: relative;
    display: block;
    flex: 1;
    width: 100%;
    min-height: 0;
    padding: 0;
    overflow: hidden;
    border: 0;
    background: #fff;
    cursor: zoom-in;
  }

  .thumb iframe {
    position: absolute;
    top: 0;
    left: 0;
    border: 0;
    transform: translateY(var(--shift, 0)) scale(var(--scale, 0.25));
    transform-origin: 0 0;
    pointer-events: none;
  }

  .box {
    position: absolute;
    border: 2px solid var(--ui-accent);
    border-radius: 2px;
    background: color-mix(in srgb, var(--ui-accent) 12%, transparent);
    pointer-events: none;
  }

  .row {
    display: flex;
    flex: 1;
    gap: 2px;
    min-height: 0;
  }

  .row .thumb {
    width: auto;
  }

  .findings {
    display: grid;
    gap: 3px;
    margin: 0;
    padding: 0;
    list-style: none;
    color: rgba(240, 238, 233, 0.76);
    font-size: 13px;
    line-height: 1.35;
  }

  .findings em {
    margin-left: 6px;
    color: rgba(240, 238, 233, 0.4);
    font-style: normal;
  }

  .scroll {
    min-height: 0;
    max-height: 100%;
    overflow-y: auto;
    user-select: text;
    cursor: text;
  }

  .mail {
    display: grid;
    gap: 6px;
    font-size: 13px;
    line-height: 1.45;
    color: rgba(240, 238, 233, 0.86);
  }

  .mail .line {
    margin: 0;
  }

  .mail .line span {
    margin-right: 8px;
    color: rgba(240, 238, 233, 0.4);
  }

  .mail .body {
    margin: 4px 0 0;
    white-space: pre-wrap;
  }

  .files {
    max-height: none;
    flex: 1;
  }

  .change-field {
    width: 100%;
    min-height: 90px;
    padding: 0;
    border: 0;
    background: none;
    color: #f0eee9;
    font: inherit;
    font-size: 13px;
    line-height: 1.4;
    outline: none;
    resize: none;
  }

  .menu {
    position: fixed;
    z-index: 8;
    display: flex;
    flex-direction: column;
    min-width: 170px;
    padding: 4px;
    border-radius: 12px;
    background: var(--ui-panel);
    box-shadow: 0 10px 30px rgb(0 0 0 / 0.35), 0 0 0 1px var(--ui-divider);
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

  .zoom {
    position: fixed;
    inset: 0;
    z-index: 9;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 14px;
    background: rgb(0 0 0 / 0.82);
    cursor: zoom-out;
  }

  .seg {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.08);
  }

  .seg button {
    padding: 4px 12px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: rgba(240, 238, 233, 0.6);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .seg button.on {
    background: rgba(255, 255, 255, 0.16);
    color: #fff;
  }

  .slot {
    position: relative;
  }

  .big {
    position: absolute;
    top: 0;
    left: 0;
    overflow: hidden;
    border-radius: 10px;
    background: #fff;
    transform-origin: 0 0;
  }

  .big iframe {
    display: block;
    width: 100%;
    height: 100%;
    border: 0;
    pointer-events: none;
  }
</style>
