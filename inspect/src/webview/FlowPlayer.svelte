<script lang="ts">
  import Pause from '@lucide/svelte/icons/pause';
  import Play from '@lucide/svelte/icons/play';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import SkipBack from '@lucide/svelte/icons/skip-back';
  import SkipForward from '@lucide/svelte/icons/skip-forward';
  import X from '@lucide/svelte/icons/x';
  import { untrack } from 'svelte';
  import { StepKind, type LoadedFlow, type Viewport } from '../host/flow-record';
  import { PHONE_MAX_WIDTH } from './flow-fold';
  import { advance, durationOf, frameAt, Motion, playStepsOf, scenesOf, Seek, seekTime, type PlayStep } from './flow-player';
  import type { Results } from './flow-status';
  import { PHONE_RADIUS_SHARE } from './recorded-layout';

  type Props = { flows: LoadedFlow[]; slug: string; results: Results; from?: number; onclose: () => void };

  let { flows, slug, results, from, onclose }: Props = $props();

  const SPEEDS = [0.5, 1, 2, 4];
  const NO_VIEWPORT: Viewport = { w: 1440, h: 900 };
  const CHIP_BELOW_LIMIT = 0.85;
  const CHIP_ABOVE_ROOM = 0.08;
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? Motion.Reduced : Motion.Full;

  const flow = $derived(flows.find((one) => one.flow.slug === slug)?.flow);
  const viewport = $derived(flow && flow.viewport.w > 0 && flow.viewport.h > 0 ? flow.viewport : NO_VIEWPORT);
  const phone = $derived(viewport.w <= PHONE_MAX_WIDTH);
  const played = $derived(playStepsOf(flows, slug, results));
  const steps = $derived(played.steps);
  const scenes = $derived(scenesOf(steps, viewport));

  let time = $state(untrack(() => (from === undefined ? 0 : seekTime(scenes, played.shared + from, Seek.Start))));
  let playing = $state(true);
  let speed = $state(1);
  let area = $state({ w: 0, h: 0 });
  let dialog = $state<HTMLDialogElement>();
  let line = $state<HTMLElement>();

  const frame = $derived(frameAt(scenes, time, motion));
  const chip = $derived(frame.typed ?? frame.keys);
  const chipAbove = $derived(frame.ring !== null && (frame.ring.y + frame.ring.h > CHIP_BELOW_LIMIT || (frame.keys !== null && frame.ring.y > CHIP_ABOVE_ROOM)));
  const step = $derived(steps[frame.index]);
  const shift = $derived(scenes[frame.index]?.shift ?? 0);
  const ended = $derived(time >= durationOf(scenes));
  const layers = $derived([frame.index, frame.index + 1].filter((index) => index < steps.length));
  const scale = $derived(Math.min(area.w / viewport.w, area.h / viewport.h) || 0);
  const size = $derived({ w: viewport.w * scale, h: viewport.h * scale });
  const caption = $derived(`${frame.index + 1} / ${steps.length} · ${step?.label ?? ''}`);
  const action = $derived(playing ? 'Pause' : ended ? 'Play again' : 'Play');

  $effect(() => dialog?.showModal());

  $effect(() => {
    if (!playing) {
      return;
    }
    let last = performance.now();
    let pending = requestAnimationFrame(function tick(now) {
      time = advance(scenes, time, Math.max(0, now - last), speed);
      last = now;
      if (ended) {
        playing = false;
        return;
      }
      pending = requestAnimationFrame(tick);
    });

    return () => cancelAnimationFrame(pending);
  });

  function seek(index: number) {
    time = seekTime(scenes, index, playing ? Seek.Start : Seek.Aim);
  }

  function toggle() {
    if (!playing && ended) {
      time = 0;
    }
    playing = !playing;
  }

  const KEYS: Record<string, () => void> = {
    ' ': toggle,
    ArrowLeft: () => seek(frame.index - 1),
    ArrowRight: () => seek(frame.index + 1),
    Home: () => seek(0),
    End: () => seek(steps.length - 1)
  };

  function keydown(event: KeyboardEvent) {
    event.stopPropagation();
    const run = KEYS[event.key];
    if (!run) {
      return;
    }
    event.preventDefault();
    run();
  }

  function scrub(event: PointerEvent) {
    const box = line!.getBoundingClientRect();
    const at = (event.clientX - box.left) / box.width;
    seek(Math.round(at * (steps.length - 1)));
  }

  function grab(event: PointerEvent) {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    scrub(event);
  }

  const dragged = (event: PointerEvent) => (event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId) && scrub(event);

  const placeOf = (index: number) => (steps.length > 1 ? (index / (steps.length - 1)) * 100 : 0);

  function layerStyle(index: number): string {
    const incoming = index !== frame.index;
    if (shift !== 0) {
      const offset = incoming ? shift * (1 - frame.leave) : -shift * frame.leave;

      return `transform:translateY(${offset * 100}%);opacity:${incoming && frame.leave === 0 ? 0 : 1}`;
    }

    return `opacity:${incoming ? frame.leave : 1}`;
  }
</script>

{#snippet screen(shown: PlayStep)}
  {#if shown.kind === StepKind.Tool || shown.kind === StepKind.Api}
    <div class="card" data-testid="player-headless">
      <span class="badge">{shown.kind === StepKind.Tool ? 'MCP' : 'API'}</span>
      <strong>{shown.label}</strong>
      {#if shown.endpoint}<code>{shown.endpoint}</code>{/if}
      {#if shown.detail}<p>{shown.detail}</p>{/if}
    </div>
  {:else if shown.picture}
    <img src={shown.picture} alt={shown.label} draggable="false" />
  {:else}
    <div class="card" data-testid="player-missing"><strong>{shown.label}</strong><p>No picture for this step</p></div>
  {/if}
{/snippet}

<dialog bind:this={dialog} class="player" aria-label={`Playing ${flow?.name ?? slug}`} data-testid="flow-player" data-step={frame.index + 1} data-playing={playing} onkeydown={keydown} {onclose}>
  <header>
    <h2>{flow?.name ?? slug}</h2>
    <button type="button" class="icon" aria-label="Close" title="Close (Esc)" data-testid="player-close" onclick={() => dialog?.close()}><X size={16} /></button>
  </header>

  <div class="area" bind:clientWidth={area.w} bind:clientHeight={area.h}>
    <div class="screen" style={`width:${size.w}px;height:${size.h}px;border-radius:${phone ? size.w * PHONE_RADIUS_SHARE : 8}px`} data-testid="player-screen">
      {#each layers as index (index)}
        <div class="layer" style={layerStyle(index)}>{@render screen(steps[index])}</div>
      {/each}
      {#if frame.ring}
        <div class="ring" data-testid="player-ring" style={`left:${frame.ring.x * 100}%;top:${frame.ring.y * 100}%;width:${frame.ring.w * 100}%;height:${frame.ring.h * 100}%;opacity:${1 - frame.leave}`}></div>
        {#if chip !== null}
          <div class="typed" class:above={chipAbove} data-testid="player-typed" style={`left:${frame.ring.x * 100}%;top:${(chipAbove ? frame.ring.y : frame.ring.y + frame.ring.h) * 100}%;opacity:${1 - frame.leave}`}>{chip}{#if frame.typed !== null}<span class="caret"></span>{/if}</div>
        {/if}
      {/if}
      {#if frame.pointer}
        <div class="pointer" data-testid="player-pointer" style={`transform:translate(${frame.pointer.x * size.w}px,${frame.pointer.y * size.h}px)`}>
          {#if frame.ripple !== null}<span class="ripple" style={`transform:translate(-50%,-50%) scale(${0.3 + frame.ripple});opacity:${1 - frame.ripple}`}></span>{/if}
          {#if phone}
            <span class="touch" class:down={frame.down}></span>
          {:else}
            <svg class="arrow" class:down={frame.down} width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round" /></svg>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  <footer>
    <div class="buttons">
      <button type="button" class="icon" aria-label="Previous step" title="Previous step (←)" data-testid="player-previous" disabled={frame.index === 0} onclick={() => seek(frame.index - 1)}><SkipBack size={15} /></button>
      <!-- svelte-ignore a11y_autofocus -->
      <button type="button" class="icon main" autofocus aria-label={action} title={`${action} (Space)`} data-testid="player-toggle" onclick={toggle}>{#if playing}<Pause size={16} />{:else if ended}<RotateCcw size={16} />{:else}<Play size={16} />{/if}</button>
      <button type="button" class="icon" aria-label="Next step" title="Next step (→)" data-testid="player-next" disabled={frame.index >= steps.length - 1} onclick={() => seek(frame.index + 1)}><SkipForward size={15} /></button>
    </div>
    <div class="track" role="slider" tabindex="0" aria-label="Step" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={frame.index + 1} aria-valuetext={caption} data-testid="player-track" onpointerdown={grab} onpointermove={dragged}>
      <div class="line" bind:this={line}>
        <div class="fill" style={`transform:scaleX(${placeOf(frame.index) / 100})`}></div>
        {#each steps as one, index (index)}
          <span class="dot" class:done={index <= frame.index} class:current={index === frame.index} class:broken={one.broken} data-testid="player-dot" style={`left:${placeOf(index)}%`}></span>
        {/each}
      </div>
    </div>
    <div class="speeds" role="group" aria-label="Speed">
      {#each SPEEDS as one (one)}
        <button type="button" class:on={speed === one} aria-pressed={speed === one} data-testid="player-speed" onclick={() => (speed = one)}>{one}x</button>
      {/each}
    </div>
    <p class="caption" data-testid="player-caption" title={step?.label}>{caption}</p>
  </footer>
</dialog>

<style>
  .player {
    box-sizing: border-box;
    flex-direction: column;
    width: min(1500px, 96vw);
    max-width: none;
    height: 94vh;
    max-height: none;
    padding: 0;
    border: 1px solid var(--ui-divider);
    border-radius: 16px;
    background: var(--ui-panel);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
    overflow: hidden;
  }

  .player[open] {
    display: flex;
  }

  .player::backdrop {
    background: color-mix(in srgb, #000 60%, transparent);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px 8px 16px;
  }

  h2 {
    margin: 0;
    overflow: hidden;
    font-size: var(--ui-text-sm);
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .area {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    min-height: 0;
    margin: 0 16px;
    overflow: hidden;
  }

  .screen {
    position: relative;
    flex: none;
    overflow: hidden;
    background: var(--ui-input);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-text) 14%, transparent);
  }

  .layer {
    position: absolute;
    inset: 0;
    background: var(--ui-panel);
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
  }

  .card {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    padding: 24px;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .card p {
    margin: 0;
    color: var(--ui-text-2);
  }

  .badge {
    padding: 2px 10px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-weight: 600;
  }

  .ring {
    position: absolute;
    border-radius: 6px;
    box-shadow:
      0 0 0 2px var(--ui-accent),
      0 0 0 6px color-mix(in srgb, var(--ui-accent) 28%, transparent);
  }

  .typed {
    position: absolute;
    max-width: 60%;
    margin-top: 30px;
    padding: 5px 10px;
    border-radius: 8px;
    background: #111;
    color: #fff;
    font-family: var(--ui-mono, ui-monospace, 'SF Mono', Menlo, monospace);
    white-space: nowrap;
    overflow: hidden;
  }

  .typed.above {
    margin-top: -14px;
    translate: 0 -100%;
  }

  .caret {
    display: inline-block;
    width: 1px;
    height: 1em;
    margin-left: 1px;
    background: currentColor;
    vertical-align: -0.15em;
  }

  .pointer {
    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    will-change: transform;
  }

  .arrow {
    position: absolute;
    top: -2px;
    left: -3px;
    filter: drop-shadow(0 2px 4px #0008);
    transform-origin: 3px 2px;
  }

  .arrow.down {
    transform: scale(0.82);
  }

  .touch {
    position: absolute;
    top: -16px;
    left: -16px;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: color-mix(in srgb, #888 55%, transparent);
    box-shadow:
      0 0 0 2px #fff,
      0 2px 8px #0008;
  }

  .touch.down {
    transform: scale(0.75);
  }

  .ripple {
    position: absolute;
    width: 56px;
    height: 56px;
    border: 3px solid var(--ui-accent);
    border-radius: 50%;
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    padding: 10px 16px 12px;
  }

  .buttons,
  .speeds {
    display: flex;
    gap: 2px;
  }

  button {
    border: 0;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    cursor: pointer;
  }

  button:hover:not(:disabled),
  button.on {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  button:focus-visible,
  .track:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 1px;
  }

  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border-radius: var(--ui-radius-full);
  }

  .main {
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .speeds button {
    padding: 4px 8px;
    border-radius: var(--ui-radius-full);
  }

  .track {
    flex: 1;
    min-width: 160px;
    padding: 12px 8px;
    border-radius: var(--ui-radius-full);
    cursor: pointer;
    touch-action: none;
  }

  .line {
    position: relative;
    height: 3px;
    background: var(--ui-input);
  }

  .fill {
    height: 100%;
    background: var(--ui-text-2);
    transform-origin: left;
  }

  .dot {
    position: absolute;
    top: 50%;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--ui-input);
    box-shadow: 0 0 0 1px var(--ui-text-3);
    translate: -50% -50%;
  }

  .dot.done {
    background: var(--ui-text-2);
  }

  .dot.broken {
    background: var(--ui-danger, #e5484d);
    box-shadow: 0 0 0 1px var(--ui-danger, #e5484d);
  }

  .dot.current {
    width: 14px;
    height: 14px;
  }

  .caption {
    flex-basis: 100%;
    margin: 0;
    overflow: hidden;
    color: var(--ui-text-2);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
</style>
