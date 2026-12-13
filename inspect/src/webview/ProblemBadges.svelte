<script lang="ts">
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Link from '@lucide/svelte/icons/link';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import SpellCheck from '@lucide/svelte/icons/spell-check';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import type { Component } from 'svelte';
  import type { Rect, Source } from '../messages';
  import { anchorOf, isVisible, placeCard, type Box, type CardSpot } from './float-card';
  import { portal } from './portal';
  import { ACTION_LABEL, ProblemAction, rolesOf } from './problem-actions';
  import { LEVEL_LABEL, LEVEL_SCORE, SCORE_MAX, levelOf, shown, type Problem, type ProblemPin } from './problem-pins';

  type Props = { area?: HTMLElement | null; viewKey?: string; pins: ProblemPin[]; rects: Record<string, Rect | null>; scale: number; onact: (problem: Problem, action: ProblemAction) => void; onselect: (pin: ProblemPin) => void; onopen: (at: Source) => void };

  let { area = null, viewKey = '', pins, rects, scale, onact, onselect, onopen }: Props = $props();

  const BADGE_PX = 18;
  const ICON_PX = 14;
  const ACTION_ICON: Record<ProblemAction, Component> = { [ProblemAction.Agent]: Sparkles, [ProblemAction.Text]: SpellCheck, [ProblemAction.Link]: Link, [ProblemAction.Ignore]: EyeOff, [ProblemAction.Restore]: RotateCcw };
  const SCORE_DOTS = Array.from({ length: SCORE_MAX }, (_, index) => index);

  const dirOf = (file: string) => file.slice(0, file.lastIndexOf('/') + 1);
  const baseOf = (source: Source) => `${source.file.slice(source.file.lastIndexOf('/') + 1)}:${source.line}`;
  const CLOSE_DELAY_MS = 150;

  let openId = $state<string | null>(null);
  let dots = $state<Record<string, HTMLElement | undefined>>({});
  let cardEl = $state<HTMLElement | null>(null);
  let spot = $state<CardSpot | null>(null);
  let innerWidth = $state(0);
  let innerHeight = $state(0);
  let closing: ReturnType<typeof setTimeout> | undefined;

  const open = $derived(pins.find((pin) => pin.id === openId) ?? null);

  const keepOpen = () => clearTimeout(closing);

  function show(id: string) {
    keepOpen();
    openId = id;
  }

  function close() {
    keepOpen();
    openId = null;
    spot = null;
  }

  function leave() {
    keepOpen();
    closing = setTimeout(close, CLOSE_DELAY_MS);
  }

  const swallow = (e: Event) => e.stopPropagation();

  const toBox = (rect: DOMRect): Box => ({ x: rect.left, y: rect.top, width: rect.width, height: rect.height });

  function viewBox(): Box {
    const canvas = area?.getBoundingClientRect();

    return canvas ? toBox(canvas) : { x: 0, y: 0, width: innerWidth, height: innerHeight };
  }

  function follow() {
    const dot = openId ? dots[openId] : undefined;
    const element = openId ? rects[openId] : null;
    if (!dot || !element) {
      close();
      return;
    }

    const view = viewBox();
    const box = toBox(dot.getBoundingClientRect());
    if (!isVisible(box, view)) {
      close();
      return;
    }
    if (!cardEl) {
      return;
    }

    spot = placeCard({ anchor: anchorOf(box, element, scale), card: { width: cardEl.offsetWidth, height: cardEl.scrollHeight }, view });
  }

  $effect(() => {
    if (openId) {
      follow();
    }
  });

  $effect(() => {
    if (!openId || !cardEl) {
      return;
    }

    const observer = new ResizeObserver(follow);
    observer.observe(cardEl);
    window.addEventListener('scroll', follow, true);

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', follow, true);
    };
  });

  let openedAt = `${viewKey}|${scale}`;

  $effect(() => {
    const now = `${viewKey}|${scale}`;
    if (now === openedAt) {
      return;
    }

    openedAt = now;
    close();
  });
</script>

<svelte:window bind:innerWidth bind:innerHeight />

{#each pins as pin (pin.id)}
  {@const rect = rects[pin.id]}
  {#if shown(rect)}
    <div class="problem" data-testid="problem-badge" data-severity={pin.severity} data-count={pin.problems.length} style={`left:${rect.x * scale - BADGE_PX / 2}px;top:${(rect.y + rect.height) * scale - BADGE_PX / 2}px`} onpointerdown={swallow} onpointerenter={() => show(pin.id)} onpointerleave={leave} role="presentation">
      <button type="button" class="dot" aria-label="Show problems" data-testid="problem-dot" bind:this={dots[pin.id]} onclick={(e) => (e.stopPropagation(), onselect(pin))}>
        {#if pin.problems.length > 1}<span class="count">{pin.problems.length}</span>{:else}<TriangleAlert size={10} strokeWidth={2.25} />{/if}
      </button>
    </div>
  {/if}
{/each}

{#if open}
  <div class="card" data-testid="problem-card" role="dialog" aria-label="Problems" tabindex="-1" use:portal bind:this={cardEl} style={`cursor:default;left:${spot?.left ?? 0}px;top:${spot?.top ?? 0}px;max-width:${spot ? `${spot.maxWidth}px` : 'none'};max-height:${spot ? `${spot.maxHeight}px` : 'none'};visibility:${spot ? 'visible' : 'hidden'}`} onpointerenter={keepOpen} onpointerleave={leave} onpointerdown={swallow} onpointerup={swallow} onclick={swallow} ondblclick={swallow} oncontextmenu={swallow}>
    {#each open.problems as problem (problem.id)}
      {@const level = levelOf(problem)}
      {@const roles = rolesOf(problem)}
      <div class="card-body" data-testid="problem-item" data-severity={problem.severity}>
        <div class="head">
          <span class="level" data-testid="problem-level" data-level={level}>
            <span class="score" data-testid="problem-score" aria-hidden="true">{#each SCORE_DOTS as dotIndex (dotIndex)}<i class:on={dotIndex < LEVEL_SCORE[level]}></i>{/each}</span>
            {LEVEL_LABEL[level]}
          </span>
          <span class="kind">{problem.from} · {problem.label}</span>
        </div>
        <p>{problem.text}</p>
        <div class="acts">
          {#each [roles.primary, roles.secondary] as action, index (index)}
            {#if action}
              {@const Icon = ACTION_ICON[action]}
              <button type="button" class={index === 0 ? 'primary' : 'secondary'} data-role={index === 0 ? 'primary' : 'secondary'} style="cursor:pointer" data-testid={`problem-${action}`} onclick={(e) => (e.stopPropagation(), onact(problem, action))}><Icon size={ICON_PX} strokeWidth={2} />{ACTION_LABEL[action]}</button>
            {/if}
          {/each}
          {#if roles.tertiary}
            {@const Icon = ACTION_ICON[roles.tertiary]}
            <button type="button" class="tertiary" data-role="tertiary" style="cursor:pointer" data-testid={`problem-${roles.tertiary}`} onclick={(e) => (e.stopPropagation(), onact(problem, roles.tertiary!))}><Icon size={ICON_PX} strokeWidth={2} />{ACTION_LABEL[roles.tertiary]}</button>
          {/if}
        </div>
      </div>
    {/each}
    <button type="button" class="path" style="cursor:pointer" data-testid="problem-path" title={`${open.source.file}:${open.source.line}`} onclick={(e) => (e.stopPropagation(), onopen(open.source))}><span class="dir">{dirOf(open.source.file)}</span><span class="base">{baseOf(open.source)}</span></button>
  </div>
{/if}

<style>
  .problem {
    position: absolute;
    z-index: 5;
  }

  .count {
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
  }

  .dot {
    display: grid;
    padding: 0;
    border: 0;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-orange);
    color: var(--ui-accent-ink);
    box-shadow:
      0 0 0 2px #fff,
      0 2px 6px rgb(0 0 0 / 35%);
    cursor: pointer;
  }

  .problem[data-severity='info'] .dot {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .problem[data-severity='error'] .dot {
    background: var(--ui-danger, #e5484d);
    color: #fff;
  }

  .card {
    position: fixed;
    z-index: 1000;
    box-sizing: border-box;
    width: 360px;
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
    padding: var(--ui-space-4);
    overflow: auto;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--ui-text) 10%, transparent),
      0 8px 28px color-mix(in srgb, #000 32%, transparent);
    color: var(--ui-text);
    font-size: var(--ui-text-md);
  }

  .card-body {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
  }

  .card-body + .card-body {
    padding-top: var(--ui-space-3);
    border-top: 1px solid color-mix(in srgb, var(--ui-text) 10%, transparent);
  }

  .head {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    min-width: 0;
  }

  .level {
    --tone: var(--ui-orange);
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    height: 22px;
    padding: 0 var(--ui-space-2);
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--tone) 16%, transparent);
    color: var(--tone);
    font-size: var(--ui-text-xs);
    font-weight: 600;
  }

  .level[data-level='high'] {
    --tone: var(--ui-danger, #e5484d);
  }

  .level[data-level='low'] {
    --tone: var(--ui-accent);
  }

  .score {
    display: inline-flex;
    gap: 2px;
  }

  .score i {
    width: 5px;
    height: 5px;
    border-radius: var(--ui-radius-full);
    background: color-mix(in srgb, var(--tone) 30%, transparent);
  }

  .score i.on {
    background: var(--tone);
  }

  .kind {
    overflow: hidden;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  p {
    margin: 0;
    font-size: 14px;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--ui-space-2);
  }

  .acts button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 var(--ui-space-3);
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm);
    font: inherit;
    font-size: var(--ui-text-sm);
    font-weight: 500;
    cursor: pointer;
  }

  .acts .primary {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .acts .primary:hover {
    background: color-mix(in srgb, var(--ui-accent) 85%, #000);
  }

  .acts .secondary {
    border-color: color-mix(in srgb, var(--ui-text) 22%, transparent);
    background: transparent;
    color: var(--ui-text);
  }

  .acts .secondary:hover {
    background: var(--ui-input-hover);
  }

  .acts .tertiary {
    margin-left: auto;
    padding: 0 var(--ui-space-2);
    background: transparent;
    color: var(--ui-text-2);
  }

  .acts .tertiary:hover {
    color: var(--ui-text);
  }

  .path {
    display: flex;
    min-width: 0;
    padding: var(--ui-space-3) 0 0;
    border: 0;
    border-top: 1px solid color-mix(in srgb, var(--ui-text) 10%, transparent);
    background: transparent;
    color: var(--ui-text-3);
    font-family: var(--vscode-editor-font-family, ui-monospace, monospace);
    font-size: var(--ui-text-xs);
    text-align: left;
    cursor: pointer;
  }

  .path:hover {
    color: var(--ui-text-2);
  }

  .dir {
    overflow: hidden;
    min-width: 0;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .base {
    flex: none;
    white-space: nowrap;
  }
</style>
