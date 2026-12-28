<script lang="ts">
  import { tick } from 'svelte';
  import CanvasShell from './CanvasShell.svelte';
  import FlowArrows from './FlowArrows.svelte';
  import FlowPlayer from './FlowPlayer.svelte';
  import FlowsEmpty from './FlowsEmpty.svelte';
  import RecordedFlows from './RecordedFlows.svelte';
  import type { Arrow } from './flows';
  import type { CanvasView } from './canvas-view';
  import type { Bounds } from './canvas-layout';
  import { findingPrompt } from './flow-agent-checks';
  import { flowList } from './flow-list-state.svelte';
  import { viewOfStep } from './flow-view';
  import { landingOf } from './flows-focus';
  import { journeyPick, journeys, shownAudience, shownJourneys, shownMode } from './journeys-state.svelte';
  import { placeholdersFor } from './placeholder-flows';
  import { CardDetail, RECORDED_GAP, RECORDED_PANEL_PAD, elementArrows, endRings, layoutRecorded, type RecordedRow } from './recorded-layout';

  const ORIGIN = { x: 0, y: 0 };
  const PLACEHOLDER_GAP = 400;
  const START_STEPS = 2.4;

  let shell = $state<{ focusOn: (bounds: Bounds) => void; fitStart: () => void }>();
  let activeKey = $state<string | null>(null);
  let played = $state<{ slug: string; from?: number } | null>(null);

  const shown = $derived(shownJourneys());
  const recorded = $derived(layoutRecorded(shown, ORIGIN, journeys.results, journeys.marks, CardDetail.Full));
  const below = $derived({ x: ORIGIN.x, y: recorded.bounds ? recorded.bounds.y + recorded.bounds.height + PLACEHOLDER_GAP : ORIGIN.y });
  const placeholders = $derived(layoutRecorded(journeys.analyzing ? placeholdersFor(shown.length, journeys.analyzing, shownMode()) : [], below, {}, {}));
  const cards = $derived([...recorded.cards, ...placeholders.cards]);
  const rows = $derived([...recorded.rows, ...placeholders.rows]);
  const lines = $derived(elementArrows(recorded.cards));
  const rings = $derived(endRings(recorded.cards));
  const active = $derived(lines.find((arrow) => arrow.key === activeKey) ?? null);
  const ring = $derived.by(() => {
    const card = recorded.cards.find((one) => active?.key.endsWith(`>${one.key}`));

    return card ? { x: card.x, y: card.y, w: card.width, h: card.height } : null;
  });

  let area = $state({ w: 0, h: 0 });

  const stepWidth = (slug: string) => (cards.find((card) => card.flow === slug)?.width ?? 0) + RECORDED_GAP;

  function leadOf(row: RecordedRow): Bounds {
    const width = Math.min(row.width, START_STEPS * stepWidth(row.slug)) + RECORDED_PANEL_PAD * 2;
    const height = area.w > 0 ? Math.max(row.panelHeight, (width * area.h) / area.w) : row.panelHeight;

    return { x: row.x - RECORDED_PANEL_PAD, y: row.y, width, height };
  }
  const bounds = $derived.by(() => {
    if (cards.length === 0) {
      return null;
    }
    const left = Math.min(...rows.map((row) => row.x)) - RECORDED_PANEL_PAD;
    const top = Math.min(...rows.map((row) => row.y));

    return { x: left, y: top, width: Math.max(...cards.map((card) => card.x + card.width)) + RECORDED_PANEL_PAD - left, height: Math.max(...rows.map((row) => row.y + row.panelHeight)) - top };
  });

  const filter = $derived(`${shownAudience()} ${shownMode()} ${journeyPick.query}`);
  let fitted = '';

  async function refit(next: string) {
    const changed = fitted !== '' && fitted !== next;
    fitted = next;
    if (!changed) {
      return;
    }
    await tick();
    shell?.fitStart();
  }

  $effect(() => void refit(filter));

  async function jump(slug: string) {
    await tick();
    await tick();
    const row = recorded.rows.find((one) => one.slug === slug) ?? recorded.rows.find((one) => one.slug === journeys.flows.find((flow) => flow.flow.slug === slug)?.flow.from?.flow);
    row && shell?.focusOn(leadOf(row));
    journeyPick.jump = null;
  }

  $effect(() => {
    const slug = journeyPick.jump;
    slug && shell && void jump(slug);
  });

  $effect(() => {
    const target = journeys.landing;
    if (!target || target === journeyPick.landed || !shell) {
      return;
    }
    const found = landingOf(target, { frames: [], recorded: recorded.cards, edges: [] });
    if (!found) {
      return;
    }
    journeyPick.landed = target;
    shell.focusOn(found.bounds);
  });

  const watch = (view: CanvasView, _viewport: unknown, touched: boolean) => touched && (journeyPick.camera = view);
  const watchArrow = (arrow: Arrow | null) => (activeKey = arrow?.key ?? null);
</script>

<div class="journeys" data-testid="flow-journeys" bind:clientWidth={area.w} bind:clientHeight={area.h}>
  {#if bounds && area.h > 0}
    <CanvasShell bind:this={shell} frames={[]} {bounds} startBounds={rows.length > 0 ? leadOf(rows[0]) : bounds} startView={journeyPick.camera} onview={watch} label="Journeys" testid="journeys-canvas" frameLabel={() => ''} hitOf={() => ({ label: '', enabled: false })} onopen={() => undefined} onclose={() => undefined}>
      {#snippet card()}{/snippet}
      {#snippet world()}
        {#if placeholders.cards.length > 0}
          <div inert aria-hidden="true" data-testid="flows-placeholder">
            <RecordedFlows cards={placeholders.cards} rows={placeholders.rows} replaying={null} onopen={() => undefined} onreplay={() => undefined} onsignin={() => undefined} skeleton />
          </div>
        {/if}
        <RecordedFlows detail={CardDetail.Full} cards={recorded.cards} rows={recorded.rows} branches={recorded.branches} replaying={journeys.replaying} onopen={journeys.open} onreplay={flowList.replay} onretake={flowList.retake} onbranch={flowList.branch} onplay={(slug, from) => (played = { slug, from })} viewOf={(slug, index) => viewOfStep(journeys.flows, slug, index)} onfix={(name, finding) => journeys.ask(findingPrompt(name, finding))} onask={journeys.ask} onsignin={journeys.signIn} signinIcon={journeys.signinIcon} hasAccount={journeys.account} />
      {/snippet}
      {#snippet overlay()}
        <FlowArrows scale={1} arrows={lines} {rings} {active} {ring} onhover={watchArrow} ontoggle={() => undefined} />
      {/snippet}
    </CanvasShell>
  {:else if !bounds && journeyPick.query === ''}
    <FlowsEmpty onask={journeys.ask} onrecord={flowList.record} />
  {:else if !bounds}
    <p class="none" data-testid="journeys-none">No journey matches "{journeyPick.query}"</p>
  {/if}
  {#if played}<FlowPlayer flows={journeys.flows} results={journeys.results} slug={played.slug} from={played.from} onclose={() => (played = null)} />{/if}
</div>

<style>
  .journeys {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }

  .journeys :global(.ring) {
    fill: color-mix(in srgb, var(--ui-accent) 18%, transparent);
    stroke-opacity: 1;
    stroke-width: 2.5px;
  }

  .none {
    margin: 48px 16px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-sm);
    text-align: center;
  }
</style>
