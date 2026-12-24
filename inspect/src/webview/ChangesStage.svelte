<script lang="ts">
  import Segmented from './Segmented.svelte';
  import { AS_TAKEN, Mode, Shown, showFor, type Choice, type View } from './changes-compare';
  import type { ShotPair } from './visual-state.svelte';

  type Props = { pair: ShotPair | null | undefined; title: string };

  let { pair, title }: Props = $props();

  const PNG_PREFIX = 'data:image/png;base64,';
  const START_AT = 50;
  const END_AT = 100;
  const MODES = [
    { value: Mode.Slide, label: 'slide' },
    { value: Mode.Side, label: 'side by side' }
  ];
  const optionsOf = (values: string[]) => [AS_TAKEN, ...values].map((value) => ({ value, label: value }));
  const DEVICES = optionsOf(['desktop', 'tablet', 'phone']);
  const THEMES = optionsOf(['light', 'dark']);
  const LANGUAGES = optionsOf(['en', 'it']);
  const NO_BEFORE_WORD = 'no before for this one';
  const WORDS: Record<Exclude<Shown, Shown.Pictures>, string> = {
    [Shown.NoBefore]: NO_BEFORE_WORD,
    [Shown.NoPicture]: 'no picture was taken for this change',
    [Shown.Loading]: 'loading'
  };

  let mode = $state(Mode.Slide);
  let choice = $state<Choice>({ device: AS_TAKEN, theme: AS_TAKEN, language: AS_TAKEN });
  let at = $state(START_AT);
  let holding = $state(false);
  let frame = $state<HTMLElement | null>(null);

  const view = $derived<View>(showFor(choice, pair));
  const shownAt = $derived(holding ? END_AT : at);

  function slide(event: PointerEvent) {
    if (!frame || !(event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) {
      return;
    }
    const box = frame.getBoundingClientRect();
    at = Math.max(0, Math.min(END_AT, ((event.clientX - box.left) / box.width) * END_AT));
  }

  function grab(event: PointerEvent) {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
</script>

<div class="stage" data-testid="changes-stage">
  <div class="canvas">
    {#if view.kind === Shown.Pictures}
      {#if mode === Mode.Slide}
        <div class="frame" bind:this={frame} data-testid="changes-slide">
          <img class="after" src="{PNG_PREFIX}{view.after}" alt="{title}, now" />
          <img class="before" style:clip-path="inset(0 {END_AT - shownAt}% 0 0)" src="{PNG_PREFIX}{view.before}" alt="{title}, before" />
          <span class="tag left">before</span>
          <span class="tag right">now</span>
          <div class="line" role="slider" tabindex="0" aria-label="Slide between before and now" aria-valuemin="0" aria-valuemax={END_AT} aria-valuenow={Math.round(shownAt)} style:left="{shownAt}%" data-testid="changes-line" onpointerdown={grab} onpointermove={slide}>
            <span class="knob"></span>
          </div>
        </div>
      {:else}
        <div class="side" data-testid="changes-side">
          <figure><img src="{PNG_PREFIX}{view.before}" alt="{title}, before" /><figcaption>before</figcaption></figure>
          <figure><img src="{PNG_PREFIX}{view.after}" alt="{title}, now" /><figcaption>now</figcaption></figure>
        </div>
      {/if}
    {:else}
      <p class="word" data-testid="changes-word">{WORDS[view.kind]}</p>
    {/if}
  </div>

  <div class="bar" data-testid="changes-bar">
    <Segmented label="How to compare" options={MODES} bind:value={mode} testid="changes-mode" />
    <button type="button" class="hold" data-testid="changes-hold" onpointerdown={() => (holding = true)} onpointerup={() => (holding = false)} onpointerleave={() => (holding = false)}>hold for before</button>
    <div class="group"><span>device</span><Segmented label="Device" options={DEVICES} bind:value={choice.device} testid="changes-device" /></div>
    <div class="group"><span>theme</span><Segmented label="Theme" options={THEMES} bind:value={choice.theme} testid="changes-theme" /></div>
    <div class="group"><span>language</span><Segmented label="Language" options={LANGUAGES} bind:value={choice.language} testid="changes-language" /></div>
  </div>
</div>

<style>
  .stage {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--sh-pad);
    min-width: 0;
    min-height: 0;
    padding: var(--sh-pad-l);
  }

  .canvas {
    display: grid;
    flex: 1;
    min-height: 0;
    place-items: center;
    overflow: auto;
    border-radius: var(--sh-r-card);
    background: var(--sh-panel);
  }

  .frame {
    position: relative;
    max-width: 100%;
    border-radius: var(--sh-r-row-l);
    overflow: hidden;
    touch-action: none;
  }

  .frame img {
    display: block;
    max-width: 100%;
    max-height: 100%;
  }

  .before {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: fill;
  }

  .tag {
    position: absolute;
    bottom: var(--sh-gap);
    padding: 2px 10px;
    border-radius: var(--sh-r-row-l);
    background: var(--sh-card);
    color: var(--ui-text);
    font-size: var(--sh-small);
  }

  .left {
    left: var(--sh-gap);
  }

  .right {
    right: var(--sh-gap);
  }

  .line {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 3px;
    margin-left: -1.5px;
    background: var(--ui-accent);
    cursor: ew-resize;
  }

  .line::before {
    content: '';
    position: absolute;
    inset: 0 -14px;
  }

  .knob {
    position: absolute;
    top: 50%;
    left: 50%;
    width: var(--sh-knob);
    height: var(--sh-knob);
    margin: calc(var(--sh-knob) / -2) 0 0 calc(var(--sh-knob) / -2);
    border-radius: 50%;
    background: var(--ui-accent);
  }

  .side {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--sh-pad);
    padding: var(--sh-pad);
  }

  .side img {
    display: block;
    width: 100%;
    border-radius: var(--sh-r-row-l);
  }

  figure {
    margin: 0;
  }

  figcaption {
    margin-top: 6px;
    color: var(--ui-text-3);
    font-size: var(--sh-small);
  }

  .word {
    margin: 0;
    color: var(--ui-text-2);
    font-size: var(--sh-text);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sh-gap);
    align-items: center;
    --seg-h: var(--sh-h28);
    --seg-text: var(--sh-text);
    --seg-r: var(--sh-r-row);
  }

  .bar :global(.segmented) {
    flex: none;
  }

  .bar :global(.segmented button) {
    flex: none;
  }

  .group {
    display: flex;
    align-items: center;
    gap: var(--sh-gap);
    color: var(--ui-text-3);
    font-size: var(--sh-small);
  }

  .hold {
    height: var(--sh-h28);
    padding: 0 var(--sh-row-pad);
    border: 0;
    border-radius: var(--sh-r-row);
    background: var(--sh-card);
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--sh-text);
    cursor: pointer;
  }

  .hold:hover {
    background: var(--sh-hover);
    color: var(--ui-text);
  }
</style>
