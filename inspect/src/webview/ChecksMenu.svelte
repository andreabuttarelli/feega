<script lang="ts">
  import { Popover } from 'bits-ui';
  import { onMount } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import type { Snippet } from 'svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import { Fix, worstSeverity, type Finding } from '../audit';
  import ChecksPanel from './ChecksPanel.svelte';
  import { SECTION_OF_FIX, Section } from './checks-section';
  import { tabCount } from './tab-badge';
  import { SOURCES, SOURCE_LABEL, type Origin } from './problem-pins';
  import { AuditState, type DesignScore } from '../host/design-audit/design-audit';

  const NO_SEVERITY = 'none';

  let { findings, onshow, seo, open = $bindable(false), shown = [], onshown = () => undefined, design = { state: AuditState.Ready, running: false }, onaudit = () => undefined, oninstall = () => undefined, inline = false }: { findings: Finding[]; onshow: () => void; seo: Snippet; open?: boolean; shown?: Origin[]; onshown?: (shown: Origin[]) => void; design?: { state: AuditState; running: boolean; score?: DesignScore | null; notice?: string | null; by?: string | null }; onaudit?: () => void; oninstall?: () => void; inline?: boolean } = $props();

  let section = $state(Section.Checks);

  const badge = $derived(tabCount(findings.length));
  const severity = $derived(worstSeverity(findings) ?? NO_SEVERITY);

  const toggled = (origin: Origin) => (shown.includes(origin) ? shown.filter((one) => one !== origin) : [...shown, origin]);

  const fix = (chosen: Fix) => (section = SECTION_OF_FIX[chosen]);

  onMount(() => {
    inline && onshow();
  });
</script>

{#snippet content()}
  {#if section === Section.Seo}
    <button type="button" class="checks-back" data-testid="checks-back" onclick={() => (section = Section.Checks)}><ArrowLeft size={12} />Page checks</button>
    {@render seo()}
  {:else}
    <ChecksPanel {findings} onfix={fix} />
    {#if design.state === AuditState.Missing}
      <button type="button" class="checks-seo" data-testid="design-install" onclick={oninstall}>Install Impeccable for design checks</button>
    {:else}
      <button type="button" class="checks-seo" data-testid="design-audit" disabled={design.running} onclick={onaudit}>{design.running ? 'Auditing design…' : 'Audit design'}</button>
    {/if}
    {#if design.notice}
      <p class="design-notice" data-testid="design-notice">{design.notice}</p>
    {/if}
    {#if design.score}
      <div class="design-score" data-testid="design-score">
        <p class="design-score-total"><b data-testid="design-score-total">{design.score.score}</b><span>/100 design score, {design.score.letter}</span></p>
        {#if design.by}
          <p class="design-score-by" data-testid="design-score-by">run by {design.by}</p>
        {/if}
        <p class="design-score-screens">desktop {design.score.desktop} · phone {design.score.mobile}</p>
        <ul class="design-score-rows">
          {#each design.score.categories as category (category.id)}
            <li data-testid="design-score-category" title={category.reason}><span>{category.label}</span><b>{category.score}</b><b>{category.mobile}</b></li>
          {/each}
        </ul>
      </div>
    {/if}
    <div class="checks-badges" role="group" aria-label="Badges on the page" data-testid="checks-badges">
      <span class="checks-badges-title">Badges</span>
      {#each SOURCES as origin (origin)}
        <button type="button" class="checks-source" class:on={shown.includes(origin)} aria-pressed={shown.includes(origin)} data-testid="badge-source" data-source={origin} onclick={() => onshown(toggled(origin))}>{SOURCE_LABEL[origin]}</button>
      {/each}
      <button type="button" class="checks-source" data-testid="badges-all" onclick={() => onshown(shown.length === SOURCES.length ? [] : [...SOURCES])}>{shown.length === SOURCES.length ? 'Hide all' : 'Show all'}</button>
    </div>
    <button type="button" class="checks-seo" data-testid="checks-seo" onclick={() => (section = Section.Seo)}>Edit page SEO</button>
  {/if}
{/snippet}

{#if inline}
  <section class="checks-inline" aria-label="Checks" data-testid="checks-section">
    <h2>checks</h2>
    {@render content()}
  </section>
{:else}
  <Popover.Root bind:open onOpenChange={(next) => next && ((section = Section.Checks), onshow())}>
    <Popover.Trigger class="checks-trigger" title="Page checks" aria-label="Page checks" data-severity={severity} data-testid="checks-button">
      {#if badge}
        <ListChecks size={12} /><span class="checks-count" data-testid="checks-badge">{badge.text}</span>
      {:else}
        <Check size={12} />
      {/if}
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content class="review-popover checks-popover" align="start" sideOffset={10} data-testid="checks-popover">
        {@render content()}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
{/if}

<style>
  .checks-inline {
    box-sizing: border-box;
    padding: 24px 12px 8px;
    color: var(--ui-text);
  }

  .checks-inline h2 {
    margin: 0 12px 4px;
    font-size: var(--sh-t20);
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  :global(.checks-trigger) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    height: 20px;
    min-width: 20px;
    flex: none;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: transparent;
    color: var(--ui-text-3);
    font: inherit;
    font-size: var(--ui-text-xs);
    font-weight: 600;
    cursor: pointer;
  }

  :global(.checks-trigger:hover),
  :global(.checks-trigger[data-state='open']) {
    background: var(--ui-hover, rgba(127, 127, 127, 0.18));
    color: var(--ui-text);
  }

  :global(.checks-trigger[data-severity='error']),
  :global(.checks-trigger[data-severity='warning']) {
    color: var(--ui-orange);
  }

  :global(.checks-trigger[data-severity='suggestion']) {
    color: var(--ui-accent);
  }

  :global(.checks-popover) {
    width: 320px;
    max-height: 70vh;
    overflow: auto;
    padding: 0;
  }

  .checks-seo,
  .checks-back {
    display: flex;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    width: 100%;
    padding: 10px var(--ui-space-4);
    border: 0;
    border-top: 1px solid var(--ui-divider);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    text-align: left;
    cursor: pointer;
  }

  .design-score {
    padding: 10px var(--ui-space-4);
    border-top: 1px solid var(--ui-divider);
  }

  .design-score-total {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin: 0 0 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .design-score-total b {
    color: var(--ui-text);
    font-size: var(--ui-text-lg);
  }

  .design-score-screens,
  .design-score-by,
  .design-notice {
    margin: 0 0 6px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .design-notice {
    padding: 10px var(--ui-space-4) 0;
    border-top: 1px solid var(--ui-divider);
  }

  .design-score-rows {
    display: grid;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--ui-text-xs);
  }

  .design-score-rows li {
    display: grid;
    grid-template-columns: 1fr 28px 28px;
    text-align: right;
  }

  .design-score-rows li span {
    text-align: left;
    color: var(--ui-text-2);
  }

  .design-score-rows b {
    color: var(--ui-text);
    font-weight: 500;
  }

  .checks-badges {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    padding: 10px var(--ui-space-4);
    border-top: 1px solid var(--ui-divider);
  }

  .checks-badges-title {
    width: 100%;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .checks-source {
    height: 22px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .checks-source.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
  }

  .checks-back {
    border-top: 0;
    border-bottom: 1px solid var(--ui-divider);
  }

  .checks-seo:hover,
  .checks-back:hover {
    color: var(--ui-text);
  }
</style>
