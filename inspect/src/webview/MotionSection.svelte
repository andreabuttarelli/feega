<script lang="ts">
  import Play from '@lucide/svelte/icons/play';
  import { MotionField, Trigger } from '@feega/live-edit/framer-motion';
  import { MotionOp, TimingTarget } from '@feega/live-edit/motion-edit';
  import { PRESETS } from '@feega/live-edit/motion-presets';
  import { ToHost, type Pick } from '../messages';
  import { toHost } from './host';
  import { CUSTOM, LOCK_HINT, Replay, cssView, cssWrite, framerView, framerWrite, replayOf, timingOf, useOf, type Cell } from './motion-section';
  import { driver, motion } from './motion-state.svelte';
  import { sourceText } from './page-bridge';
  import SectionHead from './SectionHead.svelte';
  import { builtInKey, isOpen } from './section-folds';
  import { heard } from './variants-motion-state.svelte';

  type Props = { pick: Pick; closed: string[]; ontoggle: (key: string) => void };

  let { pick, closed, ontoggle }: Props = $props();

  const key = builtInKey('Motion');
  const TIME_STEP_MS = 50;
  const TRIGGERS: { value: Trigger; label: string }[] = [
    { value: Trigger.Load, label: 'Load' },
    { value: Trigger.InView, label: 'In view' },
    { value: Trigger.Hover, label: 'Hover' }
  ];
  const CSS_TIMING = /transition|duration-|ease-|delay-/;

  const at = $derived(sourceText(pick.source));
  const framer = $derived(heard.motion && heard.motion.at === at ? heard.motion.framer : null);
  const use = $derived(framer ? null : useOf(motion.model.uses, pick.source, pick.classes));
  const timing = $derived(use ? timingOf(use) : null);
  const view = $derived(framer ? framerView(framer) : timing ? cssView(timing) : null);
  const scanned = $derived(CSS_TIMING.test(pick.classes));

  $effect(() => {
    toHost({ kind: ToHost.ReadMotion, at });
  });

  $effect(() => {
    if (scanned && at) {
      driver.scan();
    }
  });

  function write(field: MotionField, raw: string) {
    if (framer) {
      toHost({ kind: ToHost.SetMotion, at, ...framerWrite(field, raw) });
      return;
    }
    if (use) {
      driver.edit({ op: MotionOp.Timing, use, ...cssWrite(field, raw), target: TimingTarget.Transition });
    }
  }

  const REPLAY: Record<Replay, () => void> = {
    [Replay.Reload]: () => driver.replay(),
    [Replay.Hover]: () => driver.hover(at),
    [Replay.Force]: () => driver.trigger()
  };

  const commit = (field: MotionField, cell: Cell<number>, e: Event) => {
    const raw = (e.currentTarget as HTMLInputElement).value;
    if (raw !== '' && Number(raw) !== cell.value && Number(raw) >= 0) {
      write(field, raw);
    }
  };
</script>

{#if view}
  <section data-section="Motion" data-testid="motion-section">
    {#snippet replay()}
      <button type="button" class="replay" data-testid="motion-section-replay" title="Replay" aria-label="Replay" onclick={REPLAY[replayOf(Boolean(framer), framer?.trigger ?? null)]}><Play size={12} />Replay</button>
    {/snippet}
    <SectionHead title="Motion" open={isOpen(closed, key)} ontoggle={() => ontoggle(key)} actions={replay} />
    {#if isOpen(closed, key)}
      {#if view.trigger}
        <div class="row" data-row="trigger" title={view.trigger.lock ? LOCK_HINT[view.trigger.lock] : undefined}>
          <span class="label">Trigger</span>
          <div class="segmented" role="radiogroup" aria-label="Trigger">
            {#each TRIGGERS as t (t.value)}
              <button type="button" role="radio" aria-checked={view.trigger.value === t.value} class:on={view.trigger.value === t.value} disabled={view.trigger.lock !== null} data-option={t.value} onclick={() => write(MotionField.Trigger, t.value)}>{t.label}</button>
            {/each}
          </div>
          {#if view.trigger.lock}<p class="hint" data-testid="motion-lock">{LOCK_HINT[view.trigger.lock]}</p>{/if}
        </div>
      {/if}
      {#each [{ field: MotionField.Duration, label: 'Duration', cell: view.duration }, { field: MotionField.Delay, label: 'Delay', cell: view.delay }] as row (row.field)}
        <div class="row" data-row={row.field} title={row.cell.lock ? LOCK_HINT[row.cell.lock] : undefined}>
          <span class="label">{row.label}</span>
          <div class="unit"><input type="number" class="text" min="0" step={TIME_STEP_MS} value={row.cell.value ?? ''} placeholder="default" disabled={row.cell.lock !== null} aria-label={row.label} data-field={row.field} onchange={(e) => commit(row.field, row.cell, e)} /><span>ms</span></div>
          {#if row.cell.lock}<p class="hint" data-testid="motion-lock">{LOCK_HINT[row.cell.lock]}</p>{/if}
        </div>
      {/each}
      <div class="row" data-row="easing" title={view.easing.lock ? LOCK_HINT[view.easing.lock] : undefined}>
        <span class="label">Easing</span>
        <select class="text" value={view.easing.value ?? ''} disabled={view.easing.lock !== null} aria-label="Easing" data-field="easing" onchange={(e) => write(MotionField.Easing, e.currentTarget.value)}>
          {#if view.easing.value === null}<option value="" disabled>default</option>{/if}
          {#if view.easing.value === CUSTOM}<option value={CUSTOM} disabled>Custom</option>{/if}
          {#each PRESETS as preset (preset.id)}<option value={preset.id}>{preset.label}</option>{/each}
        </select>
        {#if view.easing.lock}<p class="hint" data-testid="motion-lock">{LOCK_HINT[view.easing.lock]}</p>{/if}
      </div>
    {/if}
  </section>
{/if}

<style>
  section {
    --label-w: 72px;
    padding: 0 0 8px;
    border-bottom: 1px solid var(--ui-divider);
    font-size: var(--ui-text-sm);
  }

  section:has(:global(> .head [aria-expanded='false'])) {
    padding: 4px 0;
  }

  .row {
    display: grid;
    grid-template-columns: var(--label-w) minmax(0, 1fr);
    align-items: center;
    gap: 4px 8px;
    min-height: 28px;
    padding: 4px 12px;
  }

  .label {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .hint {
    grid-column: 2;
    margin: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .text {
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .text:hover {
    border-color: var(--ui-field-border-hover);
  }

  .text:disabled {
    opacity: 0.5;
  }

  .unit {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .segmented {
    display: flex;
    gap: 2px;
    height: 28px;
    padding: 2px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .segmented button {
    flex: 1;
    min-width: 0;
    padding: 0 6px;
    border: 0;
    border-radius: 3px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-sm);
    white-space: nowrap;
    cursor: pointer;
  }

  .segmented button.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  }

  .segmented button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .replay {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 0 6px;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .replay:hover {
    color: var(--ui-text);
  }
</style>
