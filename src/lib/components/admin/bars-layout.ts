export const LABEL_PX = 44;

const CHAR_PX = 7;
const NOTE_GAP_PX = 6;
const NARROW_PX = 520;
const NARROW_PLOT_PX = 280;
const WIDE_PLOT_PX = 200;

export const plotHeight = (width: number) => (width < NARROW_PX ? NARROW_PLOT_PX : WIDE_PLOT_PX);

export const labelStep = (slot: number) => Math.max(1, Math.ceil(LABEL_PX / slot));

export function notesFit(notes: string[], slot: number) {
  if (!notes.length) {
    return false;
  }

  return slot >= Math.max(...notes.map((note) => note.length)) * CHAR_PX + NOTE_GAP_PX;
}
