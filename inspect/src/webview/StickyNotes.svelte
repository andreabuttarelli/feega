<script lang="ts">
  import { NoteTone, type Note } from '../host/flow-record';
  import { Drag, dragged } from './note-drag';

  type Props = { notes: Note[]; scale: number; onchange: (notes: Note[]) => void };

  let { notes, scale, onchange }: Props = $props();

  const TONES = Object.values(NoteTone);
  let drag: { id: string; mode: Drag; from: { x: number; y: number }; note: Note } | null = null;

  const replace = (id: string, next: Note | null) => onchange(notes.flatMap((n) => (n.id === id ? (next ? [next] : []) : [n])));

  function begin(e: PointerEvent, note: Note, mode: Drag) {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag = { id: note.id, mode, from: { x: e.clientX, y: e.clientY }, note };
  }

  function move(e: PointerEvent) {
    if (!drag) {
      return;
    }
    replace(drag.id, dragged(drag.note, drag.mode, e.clientX - drag.from.x, e.clientY - drag.from.y, scale));
  }

  const end = () => (drag = null);

  const cycle = (note: Note) => replace(note.id, { ...note, tone: TONES[(TONES.indexOf(note.tone) + 1) % TONES.length] });
</script>

{#each notes as note (note.id)}
  <div class="note {note.tone}" data-testid="sticky-note" data-id={note.id} style={`left:${note.x}px;top:${note.y}px;width:${note.w}px;height:${note.h}px`} role="group" aria-label="Note">
    <div class="head" data-testid="note-drag" role="presentation" onpointerdown={(e) => begin(e, note, Drag.Move)} onpointermove={move} onpointerup={end}>
      <button type="button" class="tone" data-testid="note-tone" aria-label="Change colour" onpointerdown={(e) => e.stopPropagation()} onclick={() => cycle(note)}></button>
      <button type="button" class="x" data-testid="note-delete" aria-label="Delete note" onpointerdown={(e) => e.stopPropagation()} onclick={() => replace(note.id, null)}>×</button>
    </div>
    <textarea data-testid="note-text" placeholder="Write a note" value={note.text} onpointerdown={(e) => e.stopPropagation()} oninput={(e) => replace(note.id, { ...note, text: e.currentTarget.value })}></textarea>
    <div class="grip" data-testid="note-resize" role="presentation" onpointerdown={(e) => begin(e, note, Drag.Resize)} onpointermove={move} onpointerup={end}></div>
  </div>
{/each}

<style>
  .note {
    position: absolute;
    display: flex;
    flex-direction: column;
    border-radius: calc(10px / var(--zoom));
    box-shadow: 0 calc(4px / var(--zoom)) calc(16px / var(--zoom)) rgb(0 0 0 / 35%);
    color: #111;
    font-size: calc(13px / var(--zoom));
  }

  .neutral {
    background: #e9e9ee;
  }

  .orange {
    background: var(--ui-orange);
  }

  .blue {
    background: var(--ui-accent);
    color: #fff;
  }

  .head {
    display: flex;
    justify-content: space-between;
    padding: calc(6px / var(--zoom));
    cursor: grab;
  }

  .tone,
  .x {
    width: calc(16px / var(--zoom));
    height: calc(16px / var(--zoom));
    padding: 0;
    border: calc(1px / var(--zoom)) solid currentColor;
    border-radius: 50%;
    background: none;
    color: inherit;
    font-size: calc(13px / var(--zoom));
    line-height: 1;
    cursor: pointer;
  }

  textarea {
    flex: 1;
    min-height: 0;
    margin: 0 calc(8px / var(--zoom)) calc(8px / var(--zoom));
    padding: 0;
    border: 0;
    outline: 0;
    resize: none;
    background: transparent;
    color: inherit;
    font: inherit;
  }

  .grip {
    position: absolute;
    right: 0;
    bottom: 0;
    width: calc(18px / var(--zoom));
    height: calc(18px / var(--zoom));
    cursor: nwse-resize;
  }
</style>
