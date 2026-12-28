<script lang="ts">
  import type { Snippet } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import Clock from '@lucide/svelte/icons/clock';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import X from '@lucide/svelte/icons/x';
  import { CardKind } from '../../../packages/swipe-model/src';
  import { Verdict, type CardView } from './swipe-card';
  import { Idle } from './avatar-motion';
  import StageDetails from './swipes/StageDetails.svelte';
  import StageGround from './swipes/StageGround.svelte';
  import StagePicture from './swipes/StagePicture.svelte';
  import StageWho from './swipes/StageWho.svelte';
  import StageWords from './swipes/StageWords.svelte';

  type Props = {
    view: CardView;
    yes: string;
    slot?: number;
    leaving?: Verdict | null;
    preview?: Verdict | null;
    shift?: string | null;
    drag?: number;
    held?: boolean;
    details?: boolean;
    inert?: boolean;
    now?: Snippet | null;
    media?: Snippet;
    note?: Snippet;
    onskip?: () => void;
    onnever?: () => void;
    onlater?: () => void;
    onapply?: () => void;
    onchange?: () => void;
    onface?: (event: MouseEvent) => void;
    onfile?: () => void;
    kind?: CardKind;
    empty?: { line: string; action: string; onaction: () => void };
  };

  let { view, yes, slot = 0, leaving = null, preview = null, shift = null, drag = 0, held = false, details = $bindable(false), inert = false, now = null, media, note, onskip, onnever, onlater, onapply, onchange, onface, onfile, kind = CardKind.PageChange, empty }: Props = $props();

  const VERDICT_PX = 200;

  const t = (name: string) => (inert ? undefined : name);
  const tint = $derived(leaving ?? preview);
  const x = $derived(tint === Verdict.Apply ? VERDICT_PX : tint === Verdict.Skip ? -VERDICT_PX : drag);
</script>

<div class="card slot-{slot}" data-kind={kind} data-empty={empty ? '' : undefined} class:preview-apply={preview === Verdict.Apply && !shift} class:leave-apply={leaving === Verdict.Apply} class:leave-skip={leaving === Verdict.Skip} class:dragged={shift !== null} style:transform={shift} data-testid={t('review-card')}>
  <StageGround project={view.project} {x} />

  {#if empty}
    <p class="empty" data-testid={t('review-empty-line')}>{empty.line}</p>
    <button type="button" class="act primary" data-testid={t('review-ask')} onclick={empty.onaction}>{empty.action}</button>
  {:else if !inert}
    <div class="meter">
      <span class="bar"><i style="width: {view.progress}%"></i></span>
      <span data-testid={t('review-count')}>{view.left} left</span>
    </div>

    <StageWho agent={view.agent} project={view.project} color={view.color} idle={Idle.Alive} details={Boolean(view.brief?.details)} ondetails={() => (details = true)} onmenu={onface} menuId="review-face" />

    <div class="split">
      <div class="picture">
        <StagePicture next={newer} now={note ? null : now} {held} resetKey={view.title} />
      </div>

      <div class="side">
        <StageWords ask={view.title} line={view.summary} brief={view.brief} {kind} askId="review-line" />
        <p class="meta"><span class="plain">{view.meta.join(' · ')}</span>{#if view.pr}<span class="sep">{' · '}</span><span class="pr">{view.pr}</span>{/if}</p>
        {#if view.chips.length || view.tag}
          <div class="chips">
            {#if view.tag}<span class="chip">{view.tag}</span>{/if}
            {#each view.chips as chip (chip.label)}
              {#if chip.label.endsWith('files') && onfile}
                <button type="button" class="chip {chip.tone}" data-testid={t('review-files')} onclick={onfile}>{chip.label}</button>
              {:else}
                <span class="chip {chip.tone}">{chip.label}</span>
              {/if}
            {/each}
          </div>
        {/if}

        <div class="actions">
          <button type="button" class="act circle" aria-label="Skip suggestion" title="No (←)" data-testid={t('review-discard')} onclick={onskip}><X size={14} /></button>
          <button type="button" class="act circle" aria-label="Snooze suggestion" title="Later (↓)" data-testid={t('review-later')} onclick={onlater}><Clock size={14} /></button>
          <button type="button" class="act primary" title="Yes (→)" data-testid={t('review-accept')} onclick={onapply}><Check size={14} />{yes}</button>
          <button type="button" class="act circle" aria-label="Change suggestion" title="Change it (↑)" data-testid={t('review-edit')} onclick={onchange}><RefreshCw size={14} /></button>
        </div>
        {#if onnever}
          <button type="button" class="never" data-testid={t('review-never')} onclick={onnever}>Don't suggest this again</button>
        {/if}
      </div>
    </div>

    {#if details && view.brief?.details}<StageDetails text={view.brief.details} onclose={() => (details = false)} />{/if}
  {/if}
</div>

{#snippet newer()}
  <div class="content">
    {#if note}
      {@render note()}
    {:else}
      {#if view.before && view.after}
        <div class="compare">
          <span class="was">{view.before}</span>
          <span class="now">{view.after}</span>
        </div>
      {/if}
      {#if media}{@render media()}{/if}
      {#if view.file}<code class="file">{view.file}</code>{/if}
    {/if}
  </div>
{/snippet}

<style>
  .card {
    position: absolute;
    inset: 0;
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    overflow: hidden;
    border-radius: 24px;
    box-shadow: 0 22px 54px rgb(0 0 0 / 0.65);
    color: #fff;
    font-size: 13px;
    isolation: isolate;
    transform-origin: 50% 85%;
    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease;
  }

  .card > :global(.ground) {
    z-index: -1;
  }

  .card.dragged {
    transition: none;
  }

  .slot-0 {
    z-index: 3;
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
  }

  .leave-apply {
    transform: translateX(118%) translateY(-16px) rotate(12deg);
    opacity: 0;
  }

  .leave-skip {
    transform: translateX(-118%) translateY(-10px) rotate(-12deg);
    opacity: 0;
  }

  .card[data-empty] {
    position: relative;
    inset: auto;
    align-items: center;
    text-align: center;
  }

  .empty {
    margin: 0;
    color: #e6e6e6;
  }

  .meter {
    display: flex;
    align-items: center;
    gap: 12px;
    color: #cccccc;
  }

  .bar {
    flex: 1;
    height: 4px;
    overflow: hidden;
    border-radius: 2px;
    background: rgb(255 255 255 / 0.28);
  }

  .bar i {
    display: block;
    height: 100%;
    background: #fff;
    transition: width 0.25s ease;
  }

  .split {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 12px;
    min-height: 0;
  }

  .picture {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 120px;
  }

  .side {
    display: flex;
    flex: none;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    min-width: 0;
  }

  @container (min-width: 720px) {
    .split {
      flex-direction: row;
      gap: 24px;
    }

    .side {
      width: 34%;
      overflow-y: auto;
    }
  }

  .content {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    gap: 12px;
    min-height: 0;
    overflow: hidden;
  }

  .content :global(.findings),
  .content :global(.mail),
  .content :global(.change-field),
  .content :global(.files),
  .compare,
  .file {
    padding: 0 16px;
  }

  .compare {
    display: grid;
    gap: 8px;
    font-size: 18px;
    line-height: 25px;
  }

  .was {
    color: #8c8c8c;
    text-decoration: line-through;
  }

  .now {
    color: #fff;
    font-weight: 600;
  }

  .file {
    overflow: hidden;
    color: #a6a6a6;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    display: flex;
    min-width: 0;
    margin: 0;
    color: #a6a6a6;
    white-space: pre;
  }

  .plain,
  .pr {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sep {
    flex: none;
  }

  .pr {
    flex: 0 1 auto;
    max-width: 45%;
    color: #ff8a3d;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: rgb(8 8 8 / 0.55);
    color: #cccccc;
    font: inherit;
  }

  button.chip {
    height: 28px;
    cursor: pointer;
  }

  .chip.orange {
    color: #ff8a3d;
  }

  .chip.blue {
    color: #7aa2ff;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .never {
    align-self: flex-start;
    height: 28px;
    padding: 0 4px;
    border: 0;
    background: none;
    color: #a6a6a6;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .never:hover {
    color: #fff;
  }

  .act {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 28px;
    border: 0;
    border-radius: 999px;
    font: inherit;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }

  .act.circle {
    flex: none;
    width: 28px;
    padding: 0;
    background: rgb(8 8 8 / 0.72);
    color: #fff;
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
</style>
