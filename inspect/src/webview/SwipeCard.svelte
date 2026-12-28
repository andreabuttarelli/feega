<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Verdict, type CardView } from './swipe-card';
  import Check from '@lucide/svelte/icons/check';
  import Clock from '@lucide/svelte/icons/clock';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import X from '@lucide/svelte/icons/x';
  import Backdrop from './SwipeBackdrop.svelte';
  import PersonaAvatar from './PersonaAvatar.svelte';
  import { Idle } from './avatar-motion';

  type Props = {
    view: CardView;
    yes: string;
    slot?: number;
    leaving?: Verdict | null;
    preview?: Verdict | null;
    shift?: string | null;
    inert?: boolean;
    media?: Snippet;
    note?: Snippet;
    onskip?: () => void;
    onnever?: () => void;
    onlater?: () => void;
    onapply?: () => void;
    onchange?: () => void;
    onface?: (event: MouseEvent) => void;
    onfile?: () => void;
    kind?: string;
    empty?: { line: string; action: string; onaction: () => void };
  };

  let { view, yes, slot = 0, leaving = null, preview = null, shift = null, inert = false, media, note, onskip, onnever, onlater, onapply, onchange, onface, onfile, kind, empty }: Props = $props();
  const t = (name: string) => (inert ? undefined : name);
</script>

<div class="card slot-{slot}" data-kind={kind} data-empty={empty ? "" : undefined} class:preview-apply={preview === Verdict.Apply && !shift} class:leave-apply={leaving === Verdict.Apply} class:leave-skip={leaving === Verdict.Skip} class:dragged={shift !== null} style:transform={shift} data-testid={t('review-card')}>
  <div class="pixel-top" aria-hidden="true"><Backdrop scene={view.scene} /></div>

  {#if empty}
    <div class="note-box empty">
      <p class="summary" data-testid={t('review-empty-line')}>{empty.line}</p>
    </div>
    <div class="actions">
      <button type="button" class="act primary" data-testid={t('review-ask')} onclick={empty.onaction}>{empty.action}</button>
    </div>
  {:else}
  <div class="meter">
    <span class="bar"><i style="width: {view.progress}%"></i></span>
    <span class="left" data-testid={t('review-count')}>{view.left} left</span>
  </div>

  <div class="card-head">
    {#if view.chips.length}
      <div class="stats">
        {#each view.chips as chip (chip.label)}
          {#if chip.label.endsWith('files') && onfile}
            <button type="button" class="stat {chip.tone}" data-testid={t('review-files')} onclick={onfile}>{chip.label}</button>
          {:else}
            <span class="stat {chip.tone}">{chip.label}</span>
          {/if}
        {/each}
      </div>
    {/if}
    <h4 data-testid={t('review-line')}>{view.title}</h4>
    <p class="meta"><span class="plain">{view.meta.join(' · ')}</span>{#if view.pr}<span class="sep">{' · '}</span><span class="pr">{view.pr}</span>{/if}</p>
  </div>

  <div class="note-box" class:fill={Boolean(media) && !note}>
    <div class="agent-row">
      <span class="who" role="presentation" oncontextmenu={onface} data-testid={t('review-face')}>
        <PersonaAvatar seed={view.seed} color={view.color} label={view.agent} size={18} idle={inert ? Idle.Off : Idle.Alive} />
        {view.agent}
      </span>
      {#if view.tag}<span class="diff-tag">{view.tag}</span>{/if}
    </div>

    {#if note}
      {@render note()}
    {:else}
      {#if view.summary}<p class="summary">{view.summary}</p>{/if}

      {#if view.before && view.after}
        <div class="compare">
          <span class="was">{view.before}</span>
          <span class="arrow" aria-hidden="true">→</span>
          <span class="now">{view.after}</span>
        </div>
      {/if}

      {#if media}{@render media()}{/if}

      {#if view.file}<code class="file">{view.file}</code>{/if}
    {/if}
  </div>

  <div class="foot">
    <div class="actions">
      <button type="button" class="act circle" aria-label="Skip suggestion" title="No (←)" data-testid={t('review-discard')} onclick={onskip}>
        <X size={15} />
      </button>
      <button type="button" class="act circle" aria-label="Snooze suggestion" title="Later (↓)" data-testid={t('review-later')} onclick={onlater}>
        <Clock size={14} />
      </button>
      <button type="button" class="act primary" title="Yes (→)" data-testid={t('review-accept')} onclick={onapply}>
        <Check size={14} />
        {yes}
      </button>
      <button type="button" class="act circle" aria-label="Change suggestion" title="Change it (↑)" data-testid={t('review-edit')} onclick={onchange}>
        <RefreshCw size={14} />
      </button>
    </div>
    {#if onnever}
      <button type="button" class="never" data-testid={t('review-never')} onclick={onnever}>Don't suggest this again</button>
    {/if}
  </div>

  {/if}

  {#if preview || leaving}
    {@const skipping = (leaving ?? preview) === Verdict.Skip}
    <span class="stamp" class:skip={skipping} aria-hidden="true">{skipping ? 'SKIP' : 'APPLY'}</span>
  {/if}
</div>

<style>
  @font-face {
    font-family: 'Swipe BDO Grotesk';
    src: url('../../../desktop/src/renderer/fonts/bdo-grotesk-variable.woff2') format('woff2');
    font-weight: 300 900;
    font-style: normal;
  }

  .card {
    --site-ink: #f0eee9;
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
    color: #fff;
    font-family: 'Swipe BDO Grotesk', system-ui, sans-serif;
    line-height: 19.2px;
    letter-spacing: -0.32px;
    font-variation-settings: 'wght' 500;
    -webkit-font-smoothing: antialiased;
    transform-origin: 50% 85%;
    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease;
  }

  .card.dragged {
    transition: none;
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
    border: 0;
    border-radius: 999px;
    font-family: inherit;
    font-size: 10px;
    letter-spacing: 0.02em;
  }

  button.stat {
    cursor: pointer;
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

  .meta {
    display: flex;
    min-width: 0;
    white-space: pre;
  }

  .plain {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sep {
    flex: none;
  }

  .pr {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 45%;
    overflow: hidden;
    color: #ff5100;
    text-overflow: ellipsis;
  }

  .note-box {
    display: grid;
    align-content: start;
    gap: 9px;
    min-height: 0;
    padding: 13px;
    overflow: hidden;
    border-radius: 11px;
    background: var(--ui-input);
  }

  .note-box.fill {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .note-box.empty {
    align-content: center;
    justify-items: center;
    text-align: center;
  }

  .card[data-empty] {
    position: relative;
    inset: auto;
    grid-template-rows: 18px auto auto;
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

  .foot {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .never {
    align-self: flex-start;
    padding: 0 4px;
    border: 0;
    background: none;
    color: rgba(240, 238, 233, 0.48);
    font: inherit;
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
  }

  .never:hover {
    color: var(--site-ink);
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
</style>
