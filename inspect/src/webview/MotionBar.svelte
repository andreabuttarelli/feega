<script lang="ts">
  import { beside } from './beside';
  import { Popover } from 'bits-ui';
  import { MotionOp, TimingField } from '@feega/live-edit/motion-edit';
  import { UseKind } from '@feega/live-edit/motion-model';
  import { offsetHead } from '@feega/live-edit/motion-css';
  import { driver, motion, selectedTrack } from './motion-state.svelte';
  import EasingChip from './EasingChip.svelte';
  import { SEGMENT_PROP, segmentsOf } from './motion-curves';
  import { iterationsText } from './animations-section';

  const TIME_STEP_MS = 50;

  const track = $derived(selectedTrack());
  const stops = $derived(track?.rule?.stops ?? []);
  const segments = $derived(track ? segmentsOf(track) : []);
  const writable = $derived(Boolean(track?.use) && !track?.rule?.builtin);
  const segment = $derived(track && track.kind === 'animation' && motion.stop !== null ? (segments.find((s) => s.from === motion.stop) ?? null) : null);
  let adding = $state({ prop: '', value: '' });
  let keyframesOpen = $state(false);

  $effect(() => {
    if (!keyframesOpen) {
      return;
    }
    const outside = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest('.anim-popover') && !target?.closest('[data-testid=keyframes-button]')) {
        keyframesOpen = false;
      }
    };
    document.addEventListener('pointerdown', outside, true);

    return () => document.removeEventListener('pointerdown', outside, true);
  });

  const timing = (field: TimingField, value: string) => track?.use && driver.edit({ op: MotionOp.Timing, use: track.use, field, value });

  const keyframe = (offset: number, prop: string, value: string) => track?.rule && driver.edit({ op: MotionOp.Keyframe, name: track.rule.name, file: track.rule.file, offset, prop, value: value.trim() });

  function addProp(offset: number) {
    if (!adding.prop.trim() || !adding.value.trim()) {
      return;
    }
    keyframe(offset, adding.prop.trim(), adding.value);
    adding = { prop: '', value: '' };
  }

  const commit = (event: Event, then: (value: string) => void) => then((event.currentTarget as HTMLInputElement).value);
  const segmentOf = (offset: number) => segments.find((s) => s.from === offset) ?? null;
</script>

<div class="motion-bar" data-testid="motion-bar">
  {#if !track}
    <p class="hint">Select a track in the timeline.</p>
  {:else}
    <h3 data-testid="motion-title">{track.label}</h3>
    {#if !track.use}<p class="hint">Not found in the source, so it is read only.</p>{/if}

    <div class="fields">
      <label>Duration
        <input type="number" min="0" step={TIME_STEP_MS} disabled={!track.use} value={track.duration} data-testid="motion-duration" onchange={(e) => commit(e, (v) => timing(TimingField.Duration, `${v}ms`))} />
      </label>
      <label>Delay
        <input type="number" min="0" step={TIME_STEP_MS} disabled={!track.use} value={track.delay} data-testid="motion-delay" onchange={(e) => commit(e, (v) => timing(TimingField.Delay, `${v}ms`))} />
      </label>
    </div>

    <div class="line">
      <span>Curve</span>
      <EasingChip title="Curve" testid="curve-chip" value={track.easing} onpreview={(easing) => driver.ease(track.id, null, easing)} oncommit={(easing) => timing(TimingField.Easing, easing)} />
    </div>

    {#if segment}
      <div class="line" data-testid="motion-segment">
        <span>{offsetHead(segment.from)} to {offsetHead(segment.to)}</span>
        {#if writable}
          <EasingChip title={`Segment ${offsetHead(segment.from)} to ${offsetHead(segment.to)}`} testid="segment-chip" value={segment.easing} onpreview={(easing) => driver.ease(track.id, segment.from, easing)} oncommit={(easing) => keyframe(segment.from, SEGMENT_PROP, easing)} />
          {#if segment.own}<button type="button" class="reset" data-testid="segment-reset" onclick={() => keyframe(segment.from, SEGMENT_PROP, '')}>Reset</button>{/if}
        {/if}
      </div>
    {/if}

    <div class="buttons">
      {#if track.kind === 'animation'}
        <Popover.Root bind:open={keyframesOpen}>
          <Popover.Trigger class="anim-button" data-testid="keyframes-button">Keyframes {stops.length}</Popover.Trigger>
          <Popover.Portal>
            <Popover.Content class="anim-popover" {...beside()} sideOffset={8} collisionPadding={8} data-testid="keyframes-popover">
              <header class="pop-head"><span>Keyframes</span></header>
              {#if !track.rule}
                <p class="hint">No @keyframes rule found for {track.name}.</p>
              {:else if track.rule.builtin}
                <p class="hint">{track.rule.name} is built into Tailwind. Define it in your theme to edit its keyframes.</p>
              {/if}
              {#each stops as stop, index (stop.offset)}
                <div class="stop" class:on={motion.stop === stop.offset} data-testid="motion-stop-editor">
                  <div class="stop-head">
                    <button type="button" class="head" onclick={() => (motion.stop = stop.offset)}>{offsetHead(stop.offset)}</button>
                    {#if writable && index < stops.length - 1 && segmentOf(stop.offset)}
                      {@const seg = segmentOf(stop.offset)!}
                      <EasingChip title={`Segment ${offsetHead(seg.from)} to ${offsetHead(seg.to)}`} testid={`stop-chip-${index}`} value={seg.easing} onpreview={(easing) => driver.ease(track.id, seg.from, easing)} oncommit={(easing) => keyframe(seg.from, SEGMENT_PROP, easing)} />
                    {/if}
                  </div>
                  {#each Object.entries(stop.decls).filter(([prop]) => prop !== SEGMENT_PROP) as [prop, value] (prop)}
                    <label class="prop">{prop}
                      <input type="text" {value} disabled={!writable} data-testid="motion-value" data-prop={prop} onchange={(e) => commit(e, (v) => keyframe(stop.offset, prop, v))} />
                    </label>
                  {/each}
                  {#if writable && motion.stop === stop.offset}
                    <div class="add">
                      <input type="text" placeholder="property" bind:value={adding.prop} />
                      <input type="text" placeholder="value" bind:value={adding.value} onkeydown={(e) => e.key === 'Enter' && addProp(stop.offset)} />
                    </div>
                  {/if}
                </div>
              {/each}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      {/if}

      <Popover.Root>
        <Popover.Trigger class="anim-button" data-testid="more-button">More</Popover.Trigger>
        <Popover.Portal>
          <Popover.Content class="anim-popover" {...beside()} sideOffset={8} collisionPadding={8} data-testid="more-popover">
            <header class="pop-head"><span>More</span></header>
            <div class="line"><span>Iterations</span><span>{iterationsText(track.iterations)}</span></div>
            <div class="line"><span>Type</span><span>{track.kind}</span></div>
            {#if track.source}<div class="line"><span>Element</span><span>{track.source}</span></div>{/if}
            {#if track.use?.kind === UseKind.Tailwind && track.use.animation}<p class="hint">Animation timing is written as an arbitrary <code>animate-[…]</code> class.</p>{/if}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  {/if}
</div>

<style>
  .motion-bar {
    padding: 4px 12px 0;
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  h3 {
    margin: 4px 0 6px;
    font-size: var(--ui-text-sm);
  }

  .hint {
    margin: 4px 0;
    color: var(--ui-text-3);
  }

  .fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 6px;
  }

  label {
    display: grid;
    gap: 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  input {
    min-width: 0;
    height: 24px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 28px;
    color: var(--ui-text-2);
  }

  .reset {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .buttons {
    display: flex;
    gap: 6px;
    margin-top: 4px;
  }

  :global(.anim-button) {
    height: 24px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .stop {
    margin-bottom: 6px;
    padding: 6px;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-text) 4%, transparent);
  }

  .stop.on {
    box-shadow: inset 0 0 0 1px var(--ui-focus, #0078d4);
  }

  .stop-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .head {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .prop {
    grid-template-columns: 84px minmax(0, 1fr);
    align-items: center;
    margin: 4px 0 0;
  }

  .add {
    display: grid;
    grid-template-columns: 84px minmax(0, 1fr);
    gap: 6px;
    margin-top: 6px;
  }
</style>
