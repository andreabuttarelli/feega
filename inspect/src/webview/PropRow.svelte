<script lang="ts">
  import { untrack } from 'svelte';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import Plus from '@lucide/svelte/icons/plus';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import X from '@lucide/svelte/icons/x';
  import { ToHost } from '../messages';
  import ColourSwatch from './ColourSwatch.svelte';
  import FontPicker from './FontPicker.svelte';
  import { toHost } from './host';
  import { ImageSource, imageSaved, imageSource, readAsBase64 } from './image-file.svelte';
  import { ControlKind, editorFor, type PropControl, type PropValue } from './prop-controls';
  import { blankOf, clamped, moveItem, scrubbed, stepOf, withField, withItem, withoutItem } from './prop-edit';
  import type { PropEnv } from './prop-env';
  import { Widget, shownControls, widgetOf } from './prop-widgets';
  import PropRow from './PropRow.svelte';

  type Props = { control: PropControl; value: unknown; env: PropEnv; label?: string; edited?: boolean; onchange: (value: PropValue | undefined) => void; onreset?: () => void };

  let { control, value, env, label, edited = false, onchange, onreset }: Props = $props();

  const widget = $derived(widgetOf(control));
  const title = $derived(label ?? control.label ?? control.name);
  const text = $derived(value === undefined || value === null ? '' : String(value));
  const number = $derived(typeof value === 'number' ? value : Number(control.default ?? control.min ?? 0));
  const options = $derived(control.options ?? []);
  const list = $derived(Array.isArray(value) ? (value as PropValue[]) : []);
  const record = $derived(typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, PropValue>) : undefined);
  const editor = $derived(editorFor(control, value));
  const scrubs = $derived(widget === Widget.Stepper || widget === Widget.Slider);
  const inline = $derived(widget !== Widget.List && widget !== Widget.Group);

  let open = $state(true);
  let dragFrom = $state<number | null>(null);
  let choosing = $state(false);
  let fileInput: HTMLInputElement | undefined = $state();
  let invalid = $state(false);

  $effect(() => {
    const url = imageSaved.url;
    if (!url || !untrack(() => choosing)) {
      return;
    }
    choosing = false;
    onchange(url);
  });

  $effect(() => {
    if (widget === Widget.Image) {
      toHost({ kind: ToHost.ImagesList });
    }
  });

  function scrub(event: PointerEvent) {
    if (!scrubs) {
      return;
    }
    const start = event.clientX;
    const from = number;
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => onchange(scrubbed(control, from, Math.round(e.clientX - start)));
    const stop = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', stop);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', stop);
  }

  const setNumber = (raw: string) => (raw.trim() === '' ? onchange(undefined) : Number.isFinite(Number(raw)) && onchange(clamped(control, Number(raw))));

  function chooseImage() {
    choosing = true;
    if (imageSource === ImageSource.Host) {
      toHost({ kind: ToHost.ImageChoose });
      return;
    }
    fileInput?.click();
  }

  async function uploaded(event: Event & { currentTarget: HTMLInputElement }) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) {
      choosing = false;
      return;
    }
    toHost({ kind: ToHost.ImageUpload, name: file.name, data: await readAsBase64(file) });
  }

  function commitJson(raw: string) {
    const read = editor.read(raw, control);
    invalid = typeof read === 'symbol';
    if (!invalid) {
      onchange(read as PropValue | undefined);
    }
  }

  const REMOTE = /^(https?:|data:)/;
  const thumbOf = (src: string) => env.previews[src] ?? (REMOTE.test(src) ? src : '');

  const optionIndex = $derived(Math.max(0, options.findIndex((option) => option === value)));
</script>

<div class="row" class:stacked={!inline} data-row={control.name} data-kind={control.kind} data-widget={widget}>
  <div class="head">
    {#if widget === Widget.Group}
      <button type="button" class="fold" aria-expanded={open} aria-label="Toggle {title}" onclick={() => (open = !open)}><ChevronDown size={12} class={open ? '' : 'shut'} /></button>
    {/if}
    <span class="label" class:scrub={scrubs} title={control.name} onpointerdown={scrub}>{title}{#if control.required && label === undefined}<span class="required" aria-label="required">*</span>{/if}</span>
    {#if widget === Widget.List}
      <button type="button" class="icon" aria-label="Add {title} item" data-testid="list-add" onclick={() => onchange([...list, blankOf(control.item as PropControl)])}><Plus size={12} /></button>
    {/if}
    {#if onreset && edited}
      <button type="button" class="icon reset" aria-label="Reset {title} to default" title="Reset to default" data-testid="prop-reset" onclick={onreset}><RotateCcw size={11} /></button>
    {/if}
  </div>

  {#if widget === Widget.Text || widget === Widget.Link}
    <div class="control">
      <input type="text" class="text" value={text} spellcheck="false" aria-label={title} data-field={control.name} list={widget === Widget.Link ? `routes-${control.name}` : undefined} placeholder={control.default === undefined ? '' : String(control.default)} onchange={(e) => onchange(e.currentTarget.value)} />
      {#if widget === Widget.Link}
        <datalist id="routes-{control.name}">{#each env.routes as route (route)}<option value={route}></option>{/each}</datalist>
      {/if}
    </div>
  {:else if widget === Widget.Textarea}
    <div class="control"><textarea class="text area" rows="3" aria-label={title} data-field={control.name} value={text} onchange={(e) => onchange(e.currentTarget.value)}></textarea></div>
  {:else if widget === Widget.Stepper}
    <div class="control">
      <input type="number" class="text" value={typeof value === 'number' ? value : ''} step={stepOf(control)} min={control.min} max={control.max} aria-label={title} data-field={control.name} onchange={(e) => setNumber(e.currentTarget.value)} />
      {#if control.unit}<span class="unit">{control.unit}</span>{/if}
    </div>
  {:else if widget === Widget.Slider}
    <div class="control">
      {#if control.kind === ControlKind.Select}
        <input type="range" class="range" min="0" max={options.length - 1} step="1" value={optionIndex} aria-label={title} data-field={control.name} oninput={(e) => onchange(options[Number(e.currentTarget.value)])} />
        <span class="unit shown">{options[optionIndex]}</span>
      {:else}
        <input type="range" class="range" min={control.min} max={control.max} step={stepOf(control)} value={number} aria-label={title} data-field={control.name} oninput={(e) => setNumber(e.currentTarget.value)} />
        <input type="number" class="text num" value={typeof value === 'number' ? value : ''} step={stepOf(control)} min={control.min} max={control.max} aria-label="{title} value" onchange={(e) => setNumber(e.currentTarget.value)} />
        {#if control.unit}<span class="unit">{control.unit}</span>{/if}
      {/if}
    </div>
  {:else if widget === Widget.Toggle}
    <label class="control switch"><input type="checkbox" role="switch" checked={value === true} aria-label={title} data-field={control.name} onchange={(e) => onchange(e.currentTarget.checked)} /><span class="track"></span></label>
  {:else if widget === Widget.Segmented}
    <div class="control">
      <div class="segmented" role="radiogroup" aria-label={title} data-field={control.name}>
        {#each options as option (option)}
          <button type="button" role="radio" aria-checked={(value ?? control.default) === option} class:on={(value ?? control.default) === option} onclick={() => onchange(option)}>{option}</button>
        {/each}
      </div>
    </div>
  {:else if widget === Widget.Dropdown}
    <div class="control">
      <select class="text" value={text} aria-label={title} data-field={control.name} onchange={(e) => onchange(options.find((option) => String(option) === e.currentTarget.value))}>
        {#if value === undefined}<option value="" disabled selected>unset</option>{/if}
        {#each options as option (option)}<option value={String(option)}>{option}</option>{/each}
      </select>
    </div>
  {:else if widget === Widget.Swatch}
    <div class="control">
      <ColourSwatch value={text || '#808080'} palette={env.palette} label={title} onchange={(pick) => onchange(pick.css)} />
      <input type="text" class="text" value={text} spellcheck="false" aria-label="{title} value" data-field={control.name} onchange={(e) => onchange(e.currentTarget.value)} />
    </div>
  {:else if widget === Widget.Image}
    <div class="control image">
      <span class="thumb" style={thumbOf(text) ? `background-image: url(${JSON.stringify(thumbOf(text))})` : ''}></span>
      <input type="text" class="text" value={text} spellcheck="false" placeholder="URL or path" aria-label={title} data-field={control.name} onchange={(e) => onchange(e.currentTarget.value)} />
      <button type="button" class="pick" data-testid="image-upload" onclick={chooseImage}>Upload</button>
      <input bind:this={fileInput} type="file" accept="image/*" hidden onchange={uploaded} />
    </div>
    {#if env.images.length}
      <div class="control assets" data-testid="image-assets">
        {#each env.images.slice(0, 12) as src (src)}
          <button type="button" class="asset" class:on={src === value} title={src} aria-label="Use {src}" style="background-image: url({JSON.stringify(thumbOf(src))})" onclick={() => onchange(src)}></button>
        {/each}
      </div>
    {/if}
  {:else if widget === Widget.Font}
    <div class="control"><FontPicker family={text} project={env.palette.fonts} placeholder="Font" onpick={(font) => onchange(font.family)} /></div>
  {:else if widget === Widget.Date}
    <div class="control"><input type="date" class="text" value={editor.show(value, control)} aria-label={title} data-field={control.name} onchange={(e) => onchange(editor.read(e.currentTarget.value, control) as PropValue | undefined)} /></div>
  {:else if widget === Widget.Content}
    <div class="control">
      <input type="text" class="text" value={editor.show(value, control)} placeholder="Text" aria-label={title} data-field={control.name} onchange={(e) => onchange({ $text: e.currentTarget.value })} />
    </div>
  {:else if widget === Widget.Json}
    <div class="control"><textarea class="text area mono" class:invalid rows="3" spellcheck="false" aria-label={title} data-field={control.name} value={editor.show(value, control)} onchange={(e) => commitJson(e.currentTarget.value)}></textarea></div>
  {:else if widget === Widget.Code}
    <div class="control"><span class="text readonly" data-field={control.name}>{editor.show(value, control)}</span></div>
  {/if}

  {#if widget === Widget.List}
    <div class="items" role="list">
      {#each list as item, index (index)}
        <div class="item" role="listitem" draggable="true" ondragstart={() => (dragFrom = index)} ondragover={(e) => e.preventDefault()} ondrop={() => dragFrom !== null && (onchange(moveItem(list, dragFrom, index)), (dragFrom = null))} data-testid="list-item">
          <span class="grip" aria-hidden="true"><GripVertical size={12} /></span>
          <div class="nested"><PropRow control={control.item as PropControl} value={item} {env} label={String(index + 1)} onchange={(next) => onchange(withItem(list, index, next as PropValue))} /></div>
          <button type="button" class="icon" aria-label="Remove item {index + 1}" data-testid="list-remove" onclick={() => onchange(withoutItem(list, index))}><X size={12} /></button>
        </div>
      {/each}
    </div>
  {:else if widget === Widget.Group && open}
    <div class="group">
      {#each shownControls(control.fields ?? []) as field (field.name)}
        <PropRow control={field} value={record?.[field.name]} {env} onchange={(next) => onchange(withField(record ?? (blankOf(control) as Record<string, PropValue>), field.name, next))} />
      {/each}
    </div>
  {/if}
</div>

<style>
  .row {
    display: grid;
    grid-template-columns: var(--label-w, 72px) minmax(0, 1fr);
    align-items: center;
    column-gap: 8px;
    min-height: 28px;
    padding: 2px 12px;
  }

  .row.stacked {
    grid-template-columns: minmax(0, 1fr);
  }

  .head {
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
  }

  .label {
    overflow: hidden;
    flex: 1;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .label.scrub {
    cursor: ew-resize;
    user-select: none;
  }

  .required {
    margin-left: 2px;
  }

  .control {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .stacked > .control {
    grid-column: 1 / -1;
  }

  .text {
    flex: 1;
    min-width: 0;
    height: 24px;
    padding: 0 6px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
  }

  .num {
    flex: none;
    width: 44px;
  }

  .area {
    height: auto;
    padding: 4px 6px;
    resize: vertical;
  }

  .mono {
    font-family: var(--ui-mono, monospace);
  }

  .invalid {
    border-color: var(--ui-danger, #d33);
  }

  .readonly {
    display: flex;
    align-items: center;
    color: var(--ui-text-2);
    font-style: italic;
  }

  .unit {
    flex: none;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .unit.shown {
    min-width: 28px;
    color: var(--ui-text);
  }

  .range {
    flex: 1;
    min-width: 0;
    accent-color: var(--ui-accent);
  }

  .segmented {
    display: flex;
    flex: 1;
    gap: 2px;
    height: 24px;
    padding: 2px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
  }

  .segmented button {
    flex: 1;
    min-width: 0;
    padding: 0 6px;
    overflow: hidden;
    border: 0;
    border-radius: 3px;
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .segmented button.on {
    background: var(--ui-thumb);
    color: var(--ui-thumb-ink);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  }

  .thumb,
  .asset {
    flex: none;
    width: 24px;
    height: 24px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input) center / cover no-repeat;
  }

  .asset {
    padding: 0;
    cursor: pointer;
  }

  .asset.on {
    border-color: var(--ui-accent);
  }

  .assets {
    flex-wrap: wrap;
    grid-column: 2;
  }

  .pick,
  .icon,
  .fold {
    display: grid;
    place-items: center;
    height: 22px;
    min-width: 22px;
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .pick {
    border: 1px solid var(--ui-field-border);
  }

  .icon {
    padding: 0;
  }

  .icon:hover,
  .fold:hover,
  .pick:hover {
    color: var(--ui-text);
  }

  .reset {
    color: var(--ui-accent);
  }

  .fold {
    padding: 0;
  }

  :global(.shut) {
    transform: rotate(-90deg);
  }

  .items,
  .group {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 2px 0 4px;
    padding-left: 8px;
    border-left: 1px solid var(--ui-divider);
  }

  .item {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .grip {
    display: grid;
    place-items: center;
    color: var(--ui-text-2);
    cursor: grab;
  }

  .nested {
    flex: 1;
    min-width: 0;
  }

  .nested :global(.row),
  .group :global(.row) {
    padding-left: 0;
    padding-right: 0;
  }

  .switch {
    cursor: pointer;
  }

  .switch input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .track {
    position: relative;
    flex: none;
    width: 30px;
    height: 18px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-line-strong);
    transition: background var(--ui-dur-fast);
  }

  .track::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-thumb);
    transition: transform var(--ui-dur-fast);
  }

  .switch input:checked + .track {
    background: var(--ui-accent);
  }

  .switch input:checked + .track::after {
    transform: translateX(12px);
  }

  .switch input:focus-visible + .track {
    outline: 2px solid var(--ui-accent);
  }
</style>
