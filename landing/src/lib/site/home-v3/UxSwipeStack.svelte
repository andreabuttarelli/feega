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

  type Proposal = {
    id: string;
    agent: string;
    seed: string;
    color: string;
    route: string;
    pr: string;
    left: string;
    progress: number;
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
      left: '3 left',
      progress: 34,
      scene: Scene.Sunset,
      title: 'put the download button above the fold',
      summary: 'Move the primary macOS CTA to the first screen and auto-detect Apple Silicon.',
      file: 'src/routes/download/+page.svelte',
      before: '3 clicks to dmg',
      after: '1 click direct',
      stats: [
        { label: '68% drop-off', tone: 'orange' },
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
      left: '2 left',
      progress: 67,
      scene: Scene.Rain,
      title: 'guard empty release tags on changelog',
      summary: 'Handle missing tag metadata without crashing the feed and render a fallback date.',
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
      left: '1 left',
      progress: 100,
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

  let mounted = $state(false);

  onMount(() => (mounted = true));
</script>

<div class="deck" aria-label="agent suggestions to review">
  {#each PROPOSALS as card, index (card.id)}
    <article class="card slot-{index}">
      <div class="pixel-top" aria-hidden="true"><Backdrop scene={card.scene} /></div>

      <div class="meter">
        <span class="bar"><i style="width: {card.progress}%"></i></span>
        <span class="left">{card.left}</span>
      </div>

      <div class="head">
        <div class="stats">
          {#each card.stats as stat (stat.label)}
            <span class="stat {stat.tone}">{stat.label}</span>
          {/each}
        </div>
        <h3>{card.title}</h3>
        <p class="meta">{card.agent} · {card.route} · <span class="pr">{card.pr}</span></p>
      </div>

      <div class="note-box">
        <div class="agent-row">
          <span class="who">
            {#if mounted}
              <PersonaAvatar seed={card.seed} color={card.color} label={card.agent} size={20} idle={Idle.Alive} />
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

      <div class="actions" aria-hidden="true">
        <span class="act circle"><X size={16} /></span>
        <span class="act circle"><Clock size={15} /></span>
        <span class="act primary"><Check size={15} />Apply changes</span>
        <span class="act circle"><RefreshCw size={15} /></span>
      </div>

      {#if index < 2}
        <span class="stamp" aria-hidden="true">APPLY</span>
      {/if}
    </article>
  {/each}
</div>

<style>
  .deck {
    position: relative;
    width: min(392px, calc(100vw - 32px));
    height: 432px;
    font-family: var(--sx-font);
    color: #fff;
  }

  .card {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-rows: 22px auto auto 1fr auto;
    gap: 12px;
    padding: 0 18px 18px;
    overflow: hidden;
    border-radius: 16px;
    background: #111;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72);
    transform-origin: 50% 85%;
    will-change: transform, opacity;
  }

  .slot-0 {
    z-index: 3;
    transform: translateX(calc(var(--s0) * 140%)) translateY(calc(var(--s0) * -18px)) rotate(calc(var(--s0) * 13deg));
    opacity: calc(1 - max(0, (var(--s0) - 0.65) / 0.35));
  }

  .slot-1 {
    z-index: 2;
    transform:
      translateX(calc(var(--s1) * 140%))
      translateY(calc((1 - var(--s0)) * 16px - var(--s1) * 18px))
      scale(calc(0.95 + var(--s0) * 0.05))
      rotate(calc(var(--s1) * 13deg));
    opacity: calc((0.72 + var(--s0) * 0.28) * (1 - max(0, (var(--s1) - 0.65) / 0.35)));
  }

  .slot-2 {
    z-index: 1;
    transform:
      translateY(calc((1 - var(--s0)) * 16px + (1 - var(--s1)) * 16px))
      scale(calc(0.9 + var(--s0) * 0.05 + var(--s1) * 0.05));
    opacity: calc(0.45 + var(--s0) * 0.27 + var(--s1) * 0.28);
  }

  .pixel-top {
    position: relative;
    margin: 0 -18px;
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
    background: #fff;
  }

  .left {
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.5);
  }

  .head {
    display: grid;
    gap: 6px;
  }

  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .stat {
    padding: 2px 8px;
    border-radius: 999px;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 10.5px;
    letter-spacing: 0.02em;
  }

  .stat.orange {
    border: 1px solid rgba(255, 81, 0, 0.45);
    background: rgba(255, 81, 0, 0.16);
    color: #ff8a57;
  }

  .stat.blue {
    border: 1px solid rgba(47, 107, 255, 0.45);
    background: rgba(47, 107, 255, 0.16);
    color: #8ab0ff;
  }

  h3 {
    margin: 0;
    font-size: 21px;
    font-weight: 400;
    font-variation-settings: 'wght' 400;
    letter-spacing: -0.04em;
    line-height: 1.12;
    color: var(--site-ink);
  }

  .meta {
    margin: 0;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 11.5px;
    color: color-mix(in srgb, var(--site-ink) 52%, transparent);
  }

  .pr {
    color: #ff5100;
  }

  .note-box {
    display: grid;
    align-content: start;
    gap: 10px;
    padding: 14px;
    border-radius: 12px;
    background: #181818;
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
    font-size: 13px;
    font-weight: 500;
    color: rgba(255, 255, 255, 0.9);
  }

  .diff-tag {
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 10.5px;
    color: rgba(255, 255, 255, 0.45);
  }

  .summary {
    margin: 0;
    font-size: 13.5px;
    line-height: 1.42;
    color: rgba(255, 255, 255, 0.78);
  }

  .compare {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 11px;
  }

  .was {
    padding: 2px 7px;
    border-radius: 6px;
    background: rgba(255, 81, 0, 0.14);
    color: #ff8a57;
  }

  .arrow {
    color: rgba(255, 255, 255, 0.4);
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
    border-radius: 7px;
    background: #121215;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 11px;
    color: rgba(255, 255, 255, 0.6);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .act {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    height: 40px;
    border-radius: 999px;
    font-size: 13.5px;
    font-weight: 600;
    white-space: nowrap;
  }

  .act.circle {
    flex: none;
    width: 40px;
    background: #181818;
    color: color-mix(in srgb, var(--site-ink) 70%, transparent);
  }

  .act.primary {
    flex: 1;
    padding: 0 16px;
    background: #ff5100;
    color: #fff;
  }

  .stamp {
    position: absolute;
    top: 46px;
    right: 22px;
    padding: 4px 12px;
    border: 2px solid #5b8dff;
    border-radius: 8px;
    background: rgba(14, 14, 16, 0.9);
    color: #8ab0ff;
    font-family: 'Fragment Mono', ui-monospace, monospace;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.08em;
    transform: rotate(-10deg);
    pointer-events: none;
  }

  .slot-0 .stamp {
    opacity: clamp(0, calc(var(--s0) * 4), 1);
  }

  .slot-1 .stamp {
    opacity: clamp(0, calc(var(--s1) * 4), 1);
  }
</style>
