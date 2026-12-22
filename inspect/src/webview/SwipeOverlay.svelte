<script lang="ts">
  import type { Snippet } from 'svelte';
  import X from '@lucide/svelte/icons/x';
  import { markdown } from './ai-markdown';
  import { clickThrough } from './click-through';
  import { clampSpan, type OverviewWidget } from './overview-widgets';

  type Props = {
    onclose: () => void;
    children: Snippet;
    summary: Snippet;
    flowsPanel?: Snippet;
    routinesPanel?: Snippet;
    widgets?: OverviewWidget[];
  };

  let { onclose, children, summary, flowsPanel, routinesPanel, widgets = [] }: Props = $props();

  const goOn = clickThrough();

  function key(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onclose();
    }
  }
</script>

<svelte:window onkeydowncapture={key} />

<div class="scrim" role="presentation" onpointerdown={(event) => (onclose(), void goOn(event))}></div>
<section class="swipe" role="dialog" aria-label="Overview" data-testid="swipe-overlay">
  <header>
    <div class="title">
      <h2>Overview</h2>
      <span class="sub">Suggestions, flows, and agent activity</span>
    </div>
    <button type="button" class="close" aria-label="Close" data-testid="swipe-close" onclick={onclose}><X size={16} /></button>
  </header>
  <div class="body">
    <div class="stage">{@render children()}</div>
    {#if flowsPanel}
      <div class="panel">{@render flowsPanel()}</div>
    {/if}
    <div class="panel">{@render summary()}</div>
    {#if routinesPanel}
      <div class="panel">{@render routinesPanel()}</div>
    {/if}
    {#each widgets as widget (widget.id)}
      <section
        class="panel widget"
        data-testid="overview-widget"
        style:grid-column={`span ${clampSpan(widget.colSpan, 3)}`}
        style:grid-row={`span ${clampSpan(widget.rowSpan, 2)}`}
      >
        <div class="widget-head">
          <div class="widget-titles">
            <h3>{widget.title}</h3>
            {#if widget.agent}
              <span class="widget-agent">{widget.agent}</span>
            {/if}
          </div>
          {#if widget.badge}
            <span class="widget-badge">{widget.badge}</span>
          {/if}
        </div>
        <article class="widget-body">{@html markdown(widget.body)}</article>
      </section>
    {/each}
  </div>
</section>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgb(0 0 0 / 0.42);
    backdrop-filter: blur(6px);
    animation: scrim-in 160ms ease-out;
  }

  @keyframes scrim-in {
    from {
      opacity: 0;
    }
  }

  .swipe {
    position: fixed;
    top: 50%;
    left: 50%;
    z-index: 61;
    display: flex;
    flex-direction: column;
    width: min(1160px, calc(100vw - 64px));
    height: min(840px, calc(100vh - 64px));
    overflow: hidden;
    transform: translate(-50%, -50%);
    border-radius: 20px;
    background: var(--ui-backdrop);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 32px 80px rgb(0 0 0 / 0.45);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20px 28px 8px;
  }

  .title {
    display: flex;
    align-items: baseline;
    gap: 10px;
    min-width: 0;
  }

  h2 {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .sub {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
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
    transition: background 140ms ease, color 140ms ease, transform 140ms ease;
  }

  .close:hover {
    background: color-mix(in srgb, var(--ui-text) 12%, transparent);
    color: var(--ui-text);
  }

  .close:active {
    transform: scale(0.95);
  }

  .body {
    display: grid;
    flex: 1;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    grid-auto-rows: auto;
    grid-auto-flow: dense;
    gap: 18px;
    min-height: 0;
    padding: 12px 28px 28px;
    overflow: auto;
    align-content: start;
  }

  .stage {
    grid-column: span 2;
    grid-row: span 2;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    width: 100%;
    max-width: 720px;
    min-width: 0;
    margin: 0 auto;
    --deck-preview-max-h: max(180px, calc(min(840px, 100vh - 64px) - 440px));
  }

  .panel {
    min-height: 180px;
    overflow: hidden;
    border: 0;
    border-radius: 16px;
    background: var(--ui-panel);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.08), 0 0 0 1px var(--ui-divider);
  }

  .widget {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px;
    min-width: 0;
  }

  .widget-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }

  .widget-titles {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .widget-head h3 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--ui-text);
  }

  .widget-agent {
    color: var(--ui-text-3);
    font-size: 11px;
  }

  .widget-badge {
    flex-shrink: 0;
    padding: 2px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ui-text) 8%, transparent);
    color: var(--ui-text-2);
    font-size: 11px;
    font-weight: 500;
  }

  .widget-body {
    overflow: auto;
    color: var(--ui-text-2);
    font-size: 12.5px;
    line-height: 1.5;
  }

  .widget-body :global(p) {
    margin: 0 0 8px;
  }

  .widget-body :global(p:last-child) {
    margin-bottom: 0;
  }

  .widget-body :global(h3),
  .widget-body :global(h4),
  .widget-body :global(h5),
  .widget-body :global(h6) {
    margin: 10px 0 4px;
    color: var(--ui-text);
    font-size: 12.5px;
    font-weight: 600;
  }

  .widget-body :global(ul),
  .widget-body :global(ol) {
    margin: 0 0 8px;
    padding-left: 18px;
  }

  .widget-body :global(code) {
    padding: 1px 4px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--ui-text) 8%, transparent);
    font-size: 11.5px;
  }

  .widget-body :global(pre) {
    overflow: auto;
    margin: 6px 0;
    padding: 10px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--ui-text) 6%, transparent);
  }

  .widget-body :global(pre code) {
    padding: 0;
    background: none;
  }

  .widget-body :global(img),
  .widget-body :global(video) {
    display: block;
    max-width: 100%;
    height: auto;
    margin: 6px 0;
    border-radius: 8px;
  }

  .widget-body :global(a) {
    color: var(--ui-accent, inherit);
    text-decoration: underline;
  }

  @media (max-width: 960px) {
    .body {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .stage {
      grid-column: span 2;
      grid-row: auto;
    }
  }

  @media (max-width: 640px) {
    .body {
      grid-template-columns: 1fr;
    }

    .stage,
    .widget {
      grid-column: span 1 !important;
      grid-row: auto !important;
    }
  }
</style>
