<script lang="ts">
  import { onMount } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import Clock from '@lucide/svelte/icons/clock';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import X from '@lucide/svelte/icons/x';
  import PersonaAvatar from '../../../../../inspect/src/webview/PersonaAvatar.svelte';
  import { Idle } from '../../../../../inspect/src/webview/avatar-motion';
  import Backdrop from './Backdrop.svelte';
  import { Scene } from '../home/dither';
  import { EDITOR_CLASS, EDITOR_CSS } from './hero/editor-theme';

  const Verdict = {
    Apply: 'apply',
    Skip: 'skip'
  } as const;
  type Verdict = (typeof Verdict)[keyof typeof Verdict];

  const AutoPhase = {
    Idle: 'idle',
    Preview: 'preview',
    Swiping: 'swiping'
  } as const;
  type AutoPhase = (typeof AutoPhase)[keyof typeof AutoPhase];

  type Proposal = {
    id: string;
    agent: string;
    seed: string;
    color: string;
    route: string;
    pr: string;
    scene: Scene;
    title: string;
    summary: string;
    file: string;
    before: string;
    after: string;
    stats: readonly { label: string; tone: 'orange' | 'blue' }[];
  };

  const PROPOSALS: readonly Proposal[] = [
    {
      id: 'download-cta',
      agent: 'ux agent',
      seed: 'feega',
      color: '#ff5100',
      route: '/download',
      pr: 'PR #143',
      scene: Scene.Sunset,
      title: 'move the download CTA above the fold',
      summary: 'Pin the primary macOS button to the first screen and auto-detect Apple Silicon.',
      file: 'src/routes/download/+page.svelte',
      before: '3 clicks to dmg',
      after: '1 click direct',
      stats: [
        { label: '42% drop-off', tone: 'orange' },
        { label: '3 -> 1 clicks', tone: 'blue' }
      ]
    },
    {
      id: 'changelog-guard',
      agent: 'qa agent',
      seed: 'qa-agent',
      color: '#2f6bff',
      route: '/changelog',
      pr: 'PR #144',
      scene: Scene.Rain,
      title: 'guard empty release tags on changelog',
      summary: 'Handle missing tag metadata without throwing a 500 and render a fallback date.',
      file: 'src/routes/changelog/+page.server.ts',
      before: '500 on empty tag',
      after: '0 errors in 200 runs',
      stats: [
        { label: '14% error rate', tone: 'orange' },
        { label: '2 files', tone: 'blue' }
      ]
    },
    {
      id: 'pricing-cta',
      agent: 'designer',
      seed: 'designer',
      color: '#ff5100',
      route: '/pricing',
      pr: 'PR #145',
      scene: Scene.Forge,
      title: 'raise contrast on the pro trial button',
      summary: 'Switch the outlined Pro CTA to a high-contrast solid pill matching the hero hierarchy.',
      file: 'src/lib/site/pricing/Pricing.svelte',
      before: 'contrast 2.4:1',
      after: 'contrast 9.1:1',
      stats: [
        { label: '+22% trial clicks', tone: 'blue' },
        { label: 'AA -> AAA', tone: 'blue' }
      ]
    }
  ];

  const SWIPE_MS = 320;
  const AUTO_DELAY_MS = 1350;
  const PREVIEW_MS = 420;
  const AUTO_SWIPE_MS = 520;
  const VISIBILITY_THRESHOLD = 0.45;

  let box: HTMLElement;
  let mounted = $state(false);
  let active = $state(0);
  let leaving = $state<Verdict | null>(null);
  let autoPhase = $state<AutoPhase>(AutoPhase.Idle);
  let interacted = false;
  let timers: ReturnType<typeof setTimeout>[] = [];

  const slotOf = (index: number) => (index - active + PROPOSALS.length) % PROPOSALS.length;

  const clearTimers = () => {
    for (const id of timers) {
      clearTimeout(id);
    }

    timers = [];
  };

  const queue = (fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timers.push(id);
  };

  const advance = (verdict: Verdict, duration = SWIPE_MS) => {
    if (leaving) {
      return;
    }

    autoPhase = AutoPhase.Idle;
    leaving = verdict;
    queue(() => {
      active = (active + 1) % PROPOSALS.length;
      leaving = null;
    }, duration);
  };

  const pick = (verdict: Verdict) => {
    interacted = true;
    clearTimers();
    advance(verdict);
  };

  const resetDeck = () => {
    interacted = true;
    clearTimers();
    autoPhase = AutoPhase.Idle;
    leaving = null;
    active = 0;
  };

  const scheduleFirstSwipe = () => {
    if (interacted || active !== 0) {
      return;
    }

    clearTimers();
    queue(() => {
      if (interacted || active !== 0) {
        return;
      }

      autoPhase = AutoPhase.Preview;
      queue(() => {
        if (interacted || active !== 0) {
          return;
        }

        autoPhase = AutoPhase.Swiping;
        leaving = Verdict.Apply;
        queue(() => {
          active = 1;
          leaving = null;
          autoPhase = AutoPhase.Idle;
        }, AUTO_SWIPE_MS);
      }, PREVIEW_MS);
    }, AUTO_DELAY_MS);
  };

  onMount(() => {
    mounted = true;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      return clearTimers;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          scheduleFirstSwipe();
          return;
        }

        if (interacted) {
          return;
        }

        clearTimers();
        autoPhase = AutoPhase.Idle;
        leaving = null;
        active = 0;
      },
      { threshold: VISIBILITY_THRESHOLD }
    );

    observer.observe(box);

    return () => {
      observer.disconnect();
      clearTimers();
    };
  });
</script>

<svelte:head>{@html `<style data-feega-editor-css>${EDITOR_CSS}</style>`}</svelte:head>

<article class="review-box" bind:this={box}>
  <header class="head">
    <h3>choices as easy as a swipe</h3>
    <p>ready diff cards. swipe right to apply, left to skip.</p>
  </header>

  <div class="stage">
    <div class="deck" aria-label="agent review cards">
      {#each PROPOSALS as card, index (card.id)}
        {@const slot = slotOf(index)}
        {@const isLeaving = slot === 0 && leaving !== null}
        {@const isPreview = slot === 0 && autoPhase === AutoPhase.Preview}
        {@const isAutoSwipe = slot === 0 && autoPhase === AutoPhase.Swiping}
        {@const progress = Math.round(((active + 1) / PROPOSALS.length) * 100)}
        {@const leftCount = PROPOSALS.length - active}
        <div
          class="card slot-{slot} {EDITOR_CLASS}"
          class:preview-apply={isPreview}
          class:auto-swipe={isAutoSwipe}
          class:leave-apply={isLeaving && leaving === Verdict.Apply}
          class:leave-skip={isLeaving && leaving === Verdict.Skip}
        >
          <div class="pixel-top" aria-hidden="true"><Backdrop scene={card.scene} /></div>

          <div class="meter">
            <span class="bar"><i style="width: {progress}%"></i></span>
            <span class="left">{leftCount} left</span>
          </div>

          <div class="card-head">
            <div class="stats">
              {#each card.stats as stat (stat.label)}
                <span class="stat {stat.tone}">{stat.label}</span>
              {/each}
            </div>
            <h4>{card.title}</h4>
            <p class="meta">{card.agent} · {card.route} · <span class="pr">{card.pr}</span></p>
          </div>

          <div class="note-box">
            <div class="agent-row">
              <span class="who">
                {#if mounted}
                  <PersonaAvatar seed={card.seed} color={card.color} label={card.agent} size={18} idle={Idle.Alive} />
                {/if}
                {card.agent}
              </span>
              <span class="diff-tag">UI + data</span>
            </div>

            <p class="summary">{card.summary}</p>

            <div class="compare">
              <span class="was">{card.before}</span>
              <span class="arrow" aria-hidden="true">→</span>
              <span class="now">{card.after}</span>
            </div>

            <code class="file">{card.file}</code>
          </div>

          <div class="actions">
            <button type="button" class="act circle" aria-label="Skip suggestion" onclick={() => pick(Verdict.Skip)}>
              <X size={15} />
            </button>
            <button type="button" class="act circle" aria-label="Snooze suggestion" onclick={() => pick(Verdict.Skip)}>
              <Clock size={14} />
            </button>
            <button type="button" class="act primary" onclick={() => pick(Verdict.Apply)}>
              <Check size={14} />
              Apply changes
            </button>
            <button type="button" class="act circle" aria-label="Reset cards" onclick={resetDeck}>
              <RefreshCw size={14} />
            </button>
          </div>

          {#if isPreview || isLeaving}
            <span class="stamp" class:skip={isLeaving && leaving === Verdict.Skip} aria-hidden="true">
              {isLeaving && leaving === Verdict.Skip ? 'SKIP' : 'APPLY'}
            </span>
          {/if}
        </div>
      {/each}
    </div>
  </div>
</article>

<style>
  .review-box {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 24px;
    font-family: var(--sx-font);
  }

  .head {
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 10px;
    max-width: 38ch;
    margin-inline: auto;
    padding-inline: 16px;
    text-align: center;
  }

  .head h3 {
    margin: 0;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    letter-spacing: -0.04em;
    line-height: 1.06;
    font-size: clamp(24px, 2.2vw, 32px);
    color: var(--site-ink);
    text-wrap: balance;
  }

  .head p {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.48;
    letter-spacing: -0.015em;
    color: color-mix(in srgb, var(--site-ink) 64%, transparent);
    text-wrap: balance;
  }

  .stage {
    display: grid;
    place-items: center;
    padding: 36px 20px 48px;
    overflow: hidden;
    border-radius: 16px;
    background-color: var(--ux-stage-color);
    background-image: var(--ux-stage-dots);
    background-size: var(--ux-stage-dot-size) var(--ux-stage-dot-size);
  }

  .deck {
    position: relative;
    width: min(372px, 100%);
    height: 416px;
    color: #fff;
  }

  .card {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-rows: 18px auto auto 1fr auto;
    gap: 11px;
    padding: 0 16px 16px;
    overflow: hidden;
    border-radius: 14px;
    background: var(--ui-panel);
    box-shadow: 0 22px 54px rgba(0, 0, 0, 0.65);
    transform-origin: 50% 85%;
    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease;
  }

  .slot-0 {
    z-index: 3;
    transform: translateY(0) scale(1);
    opacity: 1;
  }

  .slot-1 {
    z-index: 2;
    transform: translateY(14px) scale(0.95);
    opacity: 0.72;
    pointer-events: none;
  }

  .slot-2 {
    z-index: 1;
    transform: translateY(28px) scale(0.9);
    opacity: 0.44;
    pointer-events: none;
  }

  .preview-apply {
    transform: translateX(22px) translateY(-4px) rotate(3.5deg);
    transition: transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .leave-apply {
    transform: translateX(118%) translateY(-16px) rotate(12deg);
    opacity: 0;
  }

  .auto-swipe.leave-apply {
    transition: transform 0.52s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.44s ease;
  }

  .leave-skip {
    transform: translateX(-118%) translateY(-10px) rotate(-12deg);
    opacity: 0;
  }

  .pixel-top {
    position: relative;
    margin: 0 -16px;
    overflow: hidden;
  }

  .meter {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .bar {
    flex: 1;
    height: 3px;
    overflow: hidden;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.12);
  }

  .bar i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--site-ink);
    transition: width 0.25s ease;
  }

  .left {
    font-size: 10.5px;
    color: rgba(240, 238, 233, 0.5);
  }

  .card-head {
    display: grid;
    gap: 5px;
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .stat {
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 10px;
    letter-spacing: 0.02em;
  }

  .stat.orange {
    background: rgba(255, 81, 0, 0.18);
    color: #ff8a57;
  }

  .stat.blue {
    background: rgba(47, 107, 255, 0.18);
    color: #8ab0ff;
  }

  .card-head h4 {
    margin: 0;
    font-size: 19px;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    letter-spacing: -0.04em;
    line-height: 1.12;
    color: var(--site-ink);
  }

  .meta {
    margin: 0;
    font-size: 11px;
    color: color-mix(in srgb, var(--site-ink) 50%, transparent);
  }

  .pr {
    color: #ff5100;
  }

  .note-box {
    display: grid;
    align-content: start;
    gap: 9px;
    padding: 13px;
    border-radius: 11px;
    background: var(--ui-input);
  }

  .agent-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .who {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--site-ink);
  }

  .diff-tag {
    font-size: 10px;
    color: rgba(240, 238, 233, 0.44);
  }

  .summary {
    margin: 0;
    font-size: 13px;
    line-height: 1.4;
    color: rgba(240, 238, 233, 0.76);
  }

  .compare {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: 10.5px;
  }

  .was {
    padding: 2px 7px;
    border-radius: 6px;
    background: rgba(255, 81, 0, 0.14);
    color: #ff8a57;
  }

  .arrow {
    color: rgba(240, 238, 233, 0.4);
  }

  .now {
    padding: 2px 7px;
    border-radius: 6px;
    background: rgba(47, 107, 255, 0.18);
    color: #8ab0ff;
  }

  .file {
    display: block;
    overflow: hidden;
    padding: 5px 8px;
    border-radius: 6px;
    background: var(--ui-bg);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 10.5px;
    color: rgba(240, 238, 233, 0.58);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .act {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 38px;
    border: 0;
    border-radius: 999px;
    font-family: inherit;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    transition: transform 0.15s ease, filter 0.15s ease, background 0.15s ease;
  }

  .act:active {
    transform: scale(0.96);
  }

  .act.circle {
    flex: none;
    width: 38px;
    background: var(--ui-input);
    color: color-mix(in srgb, var(--site-ink) 74%, transparent);
  }

  .act.circle:hover {
    background: color-mix(in srgb, var(--ui-text) 8%, var(--ui-input));
    color: var(--site-ink);
  }

  .act.primary {
    flex: 1;
    padding: 0 14px;
    background: #ff5100;
    color: #fff;
  }

  .act.primary:hover {
    filter: brightness(1.08);
  }

  .stamp {
    position: absolute;
    top: 42px;
    right: 20px;
    padding: 4px 11px;
    border: 2px solid #4ade80;
    border-radius: 8px;
    background: rgba(14, 14, 16, 0.92);
    color: #4ade80;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    transform: rotate(-10deg);
    pointer-events: none;
  }

  .stamp.skip {
    right: auto;
    left: 20px;
    border-color: #ff7b7e;
    color: #ff7b7e;
    transform: rotate(10deg);
  }

  @media (max-width: 719px) {
    .stage {
      padding: 32px 36px 44px;
    }

    .card {
      box-shadow: none;
    }
  }

  @media (min-width: 1100px) {
    .review-box {
      grid-row: span 2;
      grid-template-rows: subgrid;
    }

    .stage {
      padding: 44px 24px 56px;
    }
  }
</style>
