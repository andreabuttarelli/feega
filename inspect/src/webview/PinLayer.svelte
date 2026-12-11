<script lang="ts">
  import type { Thread } from './comments';
  import { pageRectOf, pinsOnCard, type Point, type Rect } from './snapshot-comments';

  export type PinBox = { key: string; x: number; y: number; width: number; height: number; pageW: number };

  type Props = { boxes: PinBox[]; threads: Thread[]; commenting: boolean; active: string | null; oncompose: (key: string, rect: Rect) => void; onpin: (id: string) => void };

  let { boxes, threads, commenting, active, oncompose, onpin }: Props = $props();

  let drawing = $state<{ key: string; from: Point; to: Point } | null>(null);

  const unit = (box: PinBox) => box.width / box.pageW;

  const pageH = (box: PinBox) => box.height / unit(box);

  function local(e: PointerEvent, el: HTMLElement, box: PinBox): Point {
    const at = el.getBoundingClientRect();
    const ratio = at.width / box.width;

    return { x: (e.clientX - at.left) / ratio, y: (e.clientY - at.top) / ratio };
  }

  function press(e: PointerEvent, box: PinBox) {
    if (!commenting) {
      return;
    }
    const el = e.currentTarget as HTMLElement;
    const at = local(e, el, box);
    e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    drawing = { key: box.key, from: at, to: at };
  }

  function move(e: PointerEvent, box: PinBox) {
    if (drawing?.key === box.key) {
      drawing = { ...drawing, to: local(e, e.currentTarget as HTMLElement, box) };
    }
  }

  function release(box: PinBox) {
    if (drawing?.key !== box.key) {
      return;
    }
    const rect = pageRectOf(drawing.from, drawing.to, unit(box), { w: box.pageW, h: pageH(box) });
    drawing = null;
    oncompose(box.key, rect);
  }

  const styleOf = (box: PinBox, rect: Rect) => `left:${rect.x * unit(box)}px;top:${rect.y * unit(box)}px;width:${rect.w * unit(box)}px;height:${rect.h * unit(box)}px`;

  const draft = (box: PinBox) => (drawing?.key === box.key ? pageRectOf(drawing.from, drawing.to, unit(box), { w: box.pageW, h: pageH(box) }) : null);
</script>

{#each boxes as box (box.key)}
  <div class="layer" class:commenting data-testid="pin-layer" data-key={box.key} style={`left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px`} role="presentation" onpointerdown={(e) => press(e, box)} onpointermove={(e) => move(e, box)} onpointerup={() => release(box)}>
    {#each pinsOnCard(threads, box.key) as pin (pin.id)}
      <div class="area" class:on={active === pin.id} class:point={pin.rect.w === 0 && pin.rect.h === 0} style={styleOf(box, pin.rect)}>
        <button type="button" class="pin" data-testid="snap-pin" data-id={pin.id} aria-label={`Comment ${pin.number}`} onpointerdown={(e) => e.stopPropagation()} onclick={() => onpin(pin.id)}>{pin.number}</button>
      </div>
    {/each}
    {#if draft(box)}<div class="area draft" style={styleOf(box, draft(box)!)}></div>{/if}
  </div>
{/each}

<style>
  .layer {
    position: absolute;
    z-index: 3;
    pointer-events: none;
  }

  .layer.commenting {
    pointer-events: auto;
    cursor: crosshair;
  }

  .area {
    position: absolute;
    border: calc(2px / var(--zoom)) solid var(--ui-orange);
    border-radius: calc(4px / var(--zoom));
    background: color-mix(in srgb, var(--ui-orange) 12%, transparent);
    pointer-events: none;
  }

  .area.on {
    background: color-mix(in srgb, var(--ui-orange) 28%, transparent);
  }

  .area.point {
    border: 0;
    background: none;
  }

  .draft {
    border-style: dashed;
  }

  .pin {
    position: absolute;
    left: 0;
    top: 0;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    transform: translate(-90%, -90%);
    border: 0;
    border-radius: 50%;
    background: var(--ui-orange);
    color: #111;
    font: inherit;
    box-shadow: 0 2px 8px color-mix(in srgb, #000 35%, transparent);
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    pointer-events: auto;
  }
</style>
