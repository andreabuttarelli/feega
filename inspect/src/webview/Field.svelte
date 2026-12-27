<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { MIXED, type Shared } from '@feega/properties-panel/mixed';
  import { heldValue, liveNumber, type Held } from './scrub';
  import type { Step } from '@feega/live-edit/theme-scales';
  import { Origin, Snap, check, settled, snap, ticksAround } from './snap';
  import { fullRadiusText, typedFullRadius } from './radius-view';
  import { typedCommit } from './typed-commit';
  import { Unit, convert, cssOf, isKeyword, keywordOf, parseLength, stepOf, type UnitContext } from './units';

  type Props = {
    name: string;
    prefix?: string;
    icon?: Snippet;
    px: Shared<number>;
    units?: Unit[];
    unit?: string;
    start?: Unit | null;
    css?: string;
    context?: UnitContext;
    min?: number;
    max?: number;
    title?: string;
    steps?: Step[] | null;
    radius?: boolean;
    unset?: boolean;
    onchange: (value: string) => void;
    onpreview?: (value: string) => void;
  };

  let { name, prefix = '', icon, px, units, unit = '', start = null, css = '', context, min = -100000, max = 100000, title, steps = null, radius = false, unset = false, onchange, onpreview = () => undefined }: Props = $props();

  const COARSE = 10;
  const DRAG_PX_PER_STEP = 2;
  const DECIMALS = 3;
  const TICK_HALF_WIDTH_PX = 40;

  let picked = $state<Unit | null>(untrack(() => start));
  let scrub = $state<{ x: number; start: number } | null>(null);
  let draft = $state<number | null>(null);
  let editing = $state(false);
  let rawText = $state('');
  let held = $state<Held | null>(null);
  let locked = $state<Step | null>(null);

  const chosen = $derived(picked ?? keywordOf(css, units) ?? Unit.Px);
  $effect(() => {
    const keyword = keywordOf(css, units);
    untrack(() => {
      if (keyword !== null || (css && picked !== null && isKeyword(picked))) {
        picked = null;
      }
    });
  });

  const lengthy = $derived(Boolean(units?.length));
  const step = $derived(lengthy ? stepOf(chosen) : 1);
  const shown = $derived.by(() => {
    if (draft !== null) {
      return draft;
    }
    const kept = held && px !== MIXED ? heldValue(held, px, Date.now()) : null;
    const effective = kept ?? px;
    if (effective === MIXED || !lengthy || !context || isKeyword(chosen)) {
      return effective;
    }
    return convert({ value: effective, unit: Unit.Px }, chosen, context).value;
  });
  const fullText = $derived(radius && px !== MIXED && draft === null ? fullRadiusText(px) : null);
  const text = $derived(unset && draft === null ? '' : fullText ?? (shown === MIXED || isKeyword(chosen) ? '' : String(Number((shown as number).toFixed(DECIMALS)))));

  const snappable = $derived(Boolean(steps?.length) && (!lengthy || chosen === Unit.Px));
  const modeOf = (bypass: boolean) => (bypass || !snappable ? Snap.Off : Snap.On);
  const verdict = $derived(snappable && steps && shown !== MIXED && draft === null ? check(shown as number, steps) : null);
  const ticks = $derived(scrub && snappable && steps && draft !== null ? ticksAround(draft, steps, (TICK_HALF_WIDTH_PX / DRAG_PX_PER_STEP) * step) : []);

  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const written = (v: number) => (lengthy ? cssOf({ value: clamp(v), unit: chosen }) : String(clamp(v)));
  const emit = (v: number) => onchange(written(v));
  const live = liveNumber({
    preview: (v) => onpreview(v),
    commit: (v) => onchange(v),
    frame: (run) => requestAnimationFrame(run),
    later: (run, ms) => {
      const id = setTimeout(run, ms);
      return () => clearTimeout(id);
    }
  });
  const hold = (v: number) => (held = { value: lengthy && context && chosen !== Unit.Px && !isKeyword(chosen) ? convert({ value: v, unit: chosen }, Unit.Px, context).value : v, since: Date.now() });

  function commitText(raw: string) {
    const full = radius ? typedFullRadius(raw) : null;
    if (full) {
      if (!fullText) {
        onchange(full);
      }
      return;
    }
    if (lengthy) {
      const parsed = parseLength(raw, isKeyword(chosen) ? Unit.Px : chosen);
      if (!parsed) {
        return;
      }
      picked = parsed.unit;
      const atPx = parsed.unit === Unit.Px && steps ? settled(parsed.value, steps, Origin.Typed, Snap.On) : parsed.value;
      onchange(cssOf({ ...parsed, value: clamp(atPx) }));
      return;
    }
    const n = parseFloat(raw);
    if (Number.isFinite(n)) {
      emit(steps ? settled(n, steps, Origin.Typed, Snap.On) : n);
    }
  }

  const typed = typedCommit(commitText);

  function pickUnit(next: Unit) {
    picked = next;
    if (isKeyword(next)) {
      onchange(next);
    }
  }

  function onKey(e: KeyboardEvent) {
    const input = e.currentTarget as HTMLInputElement;
    if (e.key === 'Enter') {
      typed.commit(input.value);
      rawText = input.value;
      input.select();
      return;
    }
    const dir = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (dir && shown !== MIXED && !fullText) {
      e.preventDefault();
      const next = clamp(Number(((shown as number) + dir * step * (e.shiftKey ? COARSE : 1)).toFixed(DECIMALS)));
      draft = next;
      rawText = String(next);
      live.nudge(written(next));
      hold(next);
      draft = null;
    }
  }

  function grab(e: PointerEvent) {
    if (shown === MIXED || fullText) {
      return;
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    scrub = { x: e.clientX, start: shown as number };
  }

  function drag(e: PointerEvent) {
    if (scrub) {
      const moved = Math.round((e.clientX - scrub.x) / DRAG_PX_PER_STEP);
      const raw = clamp(Number((scrub.start + moved * step * (e.shiftKey ? COARSE : 1)).toFixed(DECIMALS)));
      const settled = steps ? snap(raw, steps, modeOf(e.altKey)) : { px: raw, step: null };
      locked = settled.step;
      draft = clamp(settled.px);
      live.move(written(draft));
    }
  }

  function drop() {
    if (scrub && draft !== null) {
      live.release(written(draft));
      hold(draft);
    }
    scrub = null;
    draft = null;
    locked = null;
  }

  function applyNearest() {
    if (verdict?.nearest) {
      onchange(written(verdict.nearest.px));
    }
  }
</script>

<label class="field" class:scrubbing={scrub} data-field={name} {title}>
  <span class="prefix" role="presentation" onpointerdown={grab} onpointermove={drag} onpointerup={drop} onlostpointercapture={drop}>
    {#if icon}{@render icon()}{:else}{prefix}{/if}
  </span>
  <input
    class="value"
    type="text"
    inputmode="decimal"
    aria-label={name}
    value={editing ? rawText : text}
    placeholder={px === MIXED ? 'Mixed' : unset ? 'normal' : ''}
    onkeydown={onKey}
    onfocus={(e) => {
      const input = e.currentTarget;
      editing = true;
      rawText = text;
      typed.focus();
      queueMicrotask(() => input.select());
    }}
    oninput={(e) => (rawText = e.currentTarget.value)}
    onblur={() => (editing = false)}
    onchange={(e) => {
      rawText = e.currentTarget.value;
      typed.commit(e.currentTarget.value);
    }}
  />
  {#if lengthy}
    <select class="unit" class:keyword={isKeyword(chosen)} value={chosen} aria-label={`${name} unit`} onchange={(e) => pickUnit(e.currentTarget.value as Unit)}>
      {#each units! as u (u)}<option value={u}>{u || '–'}</option>{/each}
    </select>
  {:else if unit}
    <span class="unit-text">{unit}</span>
  {/if}
  {#if verdict && !verdict.on && verdict.nearest}
    <button type="button" class="off-theme-dot" data-off-theme title={`Off theme. Nearest step: ${verdict.nearest.px}px (${verdict.nearest.name}). Click to apply.`} aria-label={`Off theme, apply ${verdict.nearest.px}px`} onclick={applyNearest}></button>
  {/if}
  {#if ticks.length}
    <span class="ticks" aria-hidden="true">
      {#each ticks as offset (offset)}<span class="tick" class:locked={locked !== null && offset === 0} style={`left: calc(50% + ${(offset / step) * DRAG_PX_PER_STEP}px)`}></span>{/each}
    </span>
  {/if}
</label>

<style>
  .off-theme-dot {
    position: absolute;
    bottom: 3px;
    right: 3px;
    width: 6px;
    height: 6px;
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-warning, #d9822b);
    cursor: pointer;
  }

  .ticks {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 5px;
    overflow: hidden;
    pointer-events: none;
  }

  .tick {
    position: absolute;
    bottom: 0;
    width: 1px;
    height: 4px;
    background: var(--ui-text-3);
  }

  .tick.locked {
    height: 5px;
    background: var(--ui-accent);
  }

  .field {
    display: flex;
    align-items: center;
    position: relative;
    box-sizing: border-box;
    min-width: 0;
    height: 29px;
    padding: 0 2px 0 0;
    border: 1px solid var(--ui-field-border);
    border-radius: 7px;
    background: var(--ui-input);
    box-shadow: none;
    cursor: text;
    transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
  }

  .field:hover {
    border-color: var(--ui-field-border-hover);
    background: color-mix(in srgb, var(--ui-text) 3%, var(--ui-input));
    box-shadow: none;
  }

  .field:focus-within {
    border-color: var(--ui-accent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ui-accent) 22%, transparent);
  }

  .prefix {
    display: grid;
    place-items: center;
    flex: none;
    min-width: 20px;
    height: 100%;
    color: var(--ui-text-3);
    font-size: 11px;
    font-weight: 500;
    cursor: ew-resize;
    user-select: none;
    transition: color 120ms ease;
  }

  .prefix:empty {
    min-width: 9px;
    cursor: text;
  }

  .field:hover .prefix {
    color: var(--ui-text-2);
  }

  .value {
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none !important;
    color: var(--ui-text);
    font: inherit;
    font-size: 12px;
    font-weight: 450;
    font-variant-numeric: tabular-nums;
    outline: none;
  }

  .value::placeholder {
    color: var(--ui-text-3);
  }

  .unit,
  .unit-text {
    flex: none;
    max-width: 42px;
    height: 20px;
    padding: 0 2px !important;
    border: 0;
    border-radius: 4px;
    background: none;
    background-image: none !important;
    box-shadow: none !important;
    color: var(--ui-text-3);
    font: inherit;
    font-size: 11px;
    font-weight: 500;
    text-align: right;
    appearance: none;
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .unit:not(.keyword) {
    width: 22px;
  }

  .unit-text {
    display: inline-flex;
    align-items: center;
    cursor: default;
  }

  .unit.keyword {
    max-width: 96px;
    color: var(--ui-text);
  }

  .unit:hover {
    background: color-mix(in srgb, var(--ui-text) 9%, transparent);
    color: var(--ui-text);
  }

  .scrubbing,
  .scrubbing .prefix {
    cursor: ew-resize;
  }
</style>
