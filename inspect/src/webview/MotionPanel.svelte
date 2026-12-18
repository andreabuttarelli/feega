<script lang="ts">
  import Play from '@lucide/svelte/icons/play';
  import Pause from '@lucide/svelte/icons/pause';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import MousePointer2 from '@lucide/svelte/icons/mouse-pointer-2';
  import X from '@lucide/svelte/icons/x';
  import { MotionOp, TimingField } from '@feega/live-edit/motion-edit';
  import { UseKind } from '@feega/live-edit/motion-model';
  import { driver, motion, motionTotal, motionTracks, openMotion } from './motion-state.svelte';
  import { curvePath, segmentsOf } from './motion-curves';
  import { Grab, positionOf, rulerTicks, stopTimes, timeAt, type Track } from './motion-timeline';

  const LABEL_PX = 190;
  const SNAP_MS = 50;
  const OFFSET_STEP = 0.01;
  const POLL_MS = 100;
  const MIN_DURATION_MS = 50;
  const CURVE_H = 16;

  type Drag = { grab: Grab; track?: Track; stop?: number; startX: number; delay?: number; duration?: number; offset?: number };

  let laneWidth = $state(600);
  let drag = $state<Drag | null>(null);
  let preview = $state<{ id: string; delay?: number; duration?: number; stop?: number; offset?: number } | null>(null);

  const tracks = $derived(motionTracks());
  const total = $derived(motionTotal());
  const ticks = $derived(rulerTicks(total));
  const x = (time: number) => positionOf(time, total, laneWidth);
  const snapped = (ms: number) => Math.round(ms / SNAP_MS) * SNAP_MS;
  const seconds = (ms: number) => `${(ms / 1000).toFixed(2)}s`;

  $effect(() => {
    if (!motion.live.playing) {
      return;
    }
    const timer = setInterval(() => driver.read(), POLL_MS);

    return () => clearInterval(timer);
  });

  function scrubFrom(event: PointerEvent, lane: HTMLElement) {
    const rect = lane.getBoundingClientRect();
    driver.seek(timeAt(event.clientX - rect.left, total, laneWidth));
  }

  function startScrub(event: PointerEvent) {
    const lane = event.currentTarget as HTMLElement;
    lane.setPointerCapture(event.pointerId);
    drag = { grab: Grab.Scrub, startX: event.clientX };
    scrubFrom(event, lane);
  }

  function startGrab(event: PointerEvent, grab: Grab, track: Track, stop?: number) {
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    motion.selected = track.id;
    motion.stop = stop ?? motion.stop;
    drag = { grab, track, stop, startX: event.clientX, delay: track.delay, duration: track.duration, offset: stop };
  }

  function moveDrag(event: PointerEvent) {
    if (!drag) {
      return;
    }
    if (drag.grab === Grab.Scrub) {
      scrubFrom(event, event.currentTarget as HTMLElement);
      return;
    }
    const track = drag.track!;
    const delta = ((event.clientX - drag.startX) / laneWidth) * total;
    if (drag.grab === Grab.Move) {
      preview = { id: track.id, delay: Math.max(0, snapped(drag.delay! + delta)) };
    } else if (drag.grab === Grab.Resize) {
      preview = { id: track.id, duration: Math.max(MIN_DURATION_MS, snapped(drag.duration! + delta)) };
    } else if (track.duration > 0) {
      const next = Math.min(1, Math.max(0, drag.offset! + delta / track.duration));
      preview = { id: track.id, stop: drag.stop, offset: Math.round(next / OFFSET_STEP) * OFFSET_STEP };
    }
  }

  function endDrag() {
    const current = drag;
    const shown = preview;
    drag = null;
    preview = null;
    if (!current?.track || !shown || !current.track.use) {
      return;
    }
    const { track } = current;
    if (current.grab === Grab.Stop && shown.offset !== undefined && track.rule && !track.rule.builtin && shown.offset !== shown.stop) {
      driver.edit({ op: MotionOp.MoveStop, name: track.rule.name, file: track.rule.file, from: shown.stop!, to: Number(shown.offset.toFixed(2)) });
      return;
    }
    const field = shown.delay !== undefined ? TimingField.Delay : TimingField.Duration;
    const value = shown.delay ?? shown.duration;
    if (value !== undefined && value !== (field === TimingField.Delay ? track.delay : track.duration)) {
      driver.edit({ op: MotionOp.Timing, use: track.use, field, value: `${value}ms` });
    }
  }

  const delayOf = (t: Track) => (preview?.id === t.id && preview.delay !== undefined ? preview.delay : t.delay);
  const durationOf = (t: Track) => (preview?.id === t.id && preview.duration !== undefined ? preview.duration : t.duration);
  const offsetOf = (t: Track, offset: number) => (preview?.id === t.id && preview.stop === offset && preview.offset !== undefined ? preview.offset : offset);
  const kindLabel = (t: Track) => (t.use?.kind === UseKind.Tailwind ? 'tw' : t.kind === 'animation' ? 'anim' : 'trans');
</script>

<section class="motion" data-testid="motion-panel" aria-label="Motion timeline">
  <header class="bar">
    <strong>Motion</strong>
    <button type="button" class="tool" data-testid="motion-play" aria-label={motion.live.playing ? 'Pause' : 'Play'} onclick={() => driver.play(!motion.live.playing)}>
      {#if motion.live.playing}<Pause size={14} />{:else}<Play size={14} />{/if}
    </button>
    <span class="time" data-testid="motion-time">{seconds(motion.live.time)}</span>
    <button type="button" class="text" data-testid="motion-replay" onclick={() => driver.replay()}><RotateCcw size={13} />Replay entrance</button>
    <button type="button" class="text" data-testid="motion-trigger" title="Hold the selected element in its hover state" onclick={() => driver.trigger()}><MousePointer2 size={13} />Trigger hover</button>
    <span class="spacer"></span>
    <button type="button" class="tool" aria-label="Close the timeline" data-testid="motion-close" onclick={() => openMotion(false)}><X size={14} /></button>
  </header>

  <div class="grid" style={`--label: ${LABEL_PX}px`}>
    <div class="row head">
      <span class="label"></span>
      <div class="lane ruler" role="slider" tabindex="0" aria-label="Playhead" aria-valuemin={0} aria-valuemax={total} aria-valuenow={motion.live.time} data-testid="motion-ruler" bind:clientWidth={laneWidth} onpointerdown={startScrub} onpointermove={moveDrag} onpointerup={endDrag}>
        {#each ticks as tick (tick)}<span class="tick" style={`left:${x(tick)}px`}>{seconds(tick)}</span>{/each}
      </div>
    </div>

    {#each tracks as track (track.id)}
      <div class="row" class:selected={motion.selected === track.id} data-testid="motion-track">
        <button type="button" class="label" title={track.use ? track.label : `${track.label}: not found in source`} onclick={() => ((motion.selected = track.id), (motion.stop = null))}>
          <span class="kind" data-kind={kindLabel(track)}>{kindLabel(track)}</span>{track.label}
        </button>
        <div class="lane" role="presentation" onpointerdown={startScrub} onpointermove={moveDrag} onpointerup={endDrag}>
          <div class="span" class:locked={!track.editable} style={`left:${x(delayOf(track))}px;width:${Math.max(4, x(durationOf(track)))}px`} role="presentation" onpointerdown={(e) => track.editable && startGrab(e, Grab.Move, track)} onpointermove={moveDrag} onpointerup={endDrag}>
            {#each segmentsOf(track) as seg (seg.from)}
              {@const w = Math.max(2, x((seg.to - seg.from) * durationOf(track)))}
              <svg class="seg" class:own={seg.own} data-testid="motion-segment-curve" width={w} height={CURVE_H} viewBox={`0 0 ${w} ${CURVE_H}`} style={`left:${x(seg.from * durationOf(track))}px`}><path d={curvePath(seg.easing, w, CURVE_H - 4, 24)} transform="translate(0 2)" /></svg>
            {/each}
            {#each stopTimes(track) as stop (stop.offset)}
              <button type="button" class="stop" class:on={motion.selected === track.id && motion.stop === stop.offset} data-testid="motion-stop" aria-label={`Keyframe at ${Math.round(stop.offset * 100)}%`} style={`left:${x(offsetOf(track, stop.offset) * durationOf(track))}px`} onpointerdown={(e) => track.editable && track.rule && !track.rule.builtin ? startGrab(e, Grab.Stop, track, stop.offset) : ((motion.selected = track.id), (motion.stop = stop.offset), e.stopPropagation())} onpointermove={moveDrag} onpointerup={endDrag}></button>
            {/each}
            {#if track.editable}<span class="grip" role="presentation" data-testid="motion-resize" onpointerdown={(e) => startGrab(e, Grab.Resize, track)} onpointermove={moveDrag} onpointerup={endDrag}></span>{/if}
          </div>
        </div>
      </div>
    {:else}
      <p class="empty" data-testid="motion-empty">No animations on this page. Replay the entrance, or select an element and trigger its hover.</p>
    {/each}

    <div class="playhead" data-testid="motion-playhead" style={`left:calc(var(--label) + ${x(motion.live.time)}px)`}></div>
  </div>
</section>

<style>
  .motion {
    flex: none;
    position: relative;
    z-index: 25;
    height: 240px;
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--ui-divider);
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    user-select: none;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    flex: none;
    padding: 0 8px;
    border-bottom: 1px solid var(--ui-divider);
  }

  .spacer {
    flex: 1;
  }

  .time {
    min-width: 48px;
    color: var(--ui-text-2);
    font-variant-numeric: tabular-nums;
  }

  .tool,
  .text {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  .tool:hover,
  .text:hover {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .grid {
    position: relative;
    flex: 1;
    overflow: auto;
  }

  .row {
    display: grid;
    grid-template-columns: var(--label) minmax(0, 1fr);
    height: 28px;
    border-bottom: 1px solid color-mix(in srgb, var(--ui-divider) 60%, transparent);
  }

  .row.selected {
    background: color-mix(in srgb, var(--ui-text) 5%, transparent);
  }

  .label {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 0 8px;
    overflow: hidden;
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .kind {
    flex: none;
    padding: 0 4px;
    border-radius: 3px;
    background: var(--ui-input);
    color: var(--ui-text-3);
    font-size: 10px;
  }

  .lane {
    position: relative;
    min-width: 0;
    cursor: col-resize;
  }

  .ruler {
    height: 28px;
    border-left: 1px solid var(--ui-divider);
  }

  .tick {
    position: absolute;
    top: 7px;
    padding-left: 4px;
    border-left: 1px solid var(--ui-divider);
    color: var(--ui-text-3);
    font-size: 10px;
    font-variant-numeric: tabular-nums;
  }

  .span {
    position: absolute;
    top: 6px;
    height: 16px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--ui-focus, #0078d4) 55%, transparent);
    box-shadow: inset 0 0 0 1px var(--ui-focus, #0078d4);
    cursor: grab;
  }

  .span.locked {
    background: color-mix(in srgb, var(--ui-text) 18%, transparent);
    box-shadow: inset 0 0 0 1px var(--ui-divider);
    cursor: default;
  }

  .seg {
    position: absolute;
    top: 0;
    pointer-events: none;
    overflow: visible;
  }

  .seg path {
    fill: none;
    stroke: rgb(255 255 255 / 0.75);
    stroke-width: 1.25;
  }

  .seg.own path {
    stroke: #ffb020;
  }

  .stop {
    position: absolute;
    top: 2px;
    width: 10px;
    height: 10px;
    margin-left: -5px;
    padding: 0;
    border: 1px solid var(--ui-panel);
    border-radius: 2px;
    background: var(--ui-text);
    transform: rotate(45deg);
    cursor: ew-resize;
  }

  .stop.on {
    background: #ffb020;
  }

  .grip {
    position: absolute;
    top: 0;
    right: 0;
    width: 6px;
    height: 100%;
    cursor: ew-resize;
  }

  .playhead {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: #ff4d4d;
    pointer-events: none;
  }

  .empty {
    margin: 0;
    padding: 12px;
    color: var(--ui-text-3);
  }
</style>
