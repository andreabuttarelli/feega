export type Region = { x: number; y: number; w: number; h: number };

export enum ChangeShape {
  Replaced = 'replaced',
  Text = 'text',
  NewPage = 'new-page'
}

export type PageDiff =
  | { shape: ChangeShape.Replaced; regions: Region[] }
  | { shape: ChangeShape.Text; was: string; now: string }
  | { shape: ChangeShape.NewPage };

export type View = { width: number; height: number };

export type Frame = { zoom: number; focus: { x: number; y: number } };

export enum Side {
  Now = 'now',
  New = 'new'
}

export enum Reveal {
  Opening = 'opening',
  Wiping = 'wiping',
  Resting = 'resting'
}

export enum Motion {
  Full = 'full',
  Reduced = 'reduced'
}

export enum PictureSlot {
  Ready = 'ready',
  Missing = 'missing'
}

export enum PicturesKind {
  Both = 'both',
  NewPage = 'new-page',
  Missing = 'missing'
}

export type CompareState = {
  shown: Side;
  reveal: Reveal;
  holding: boolean;
};

export const OPEN_ON_NOW_MS = 1000;
export const WIPE_MS = 480;

const MAX_ZOOM = 2.4;
const FILL = 0.8;
const SMALL_AREA = 0.08;

export function frameOf(region: Region, view: View, pageAspect: number): Frame {
  const byWidth = FILL / region.w;
  const byHeight = (FILL * view.height * pageAspect) / (view.width * region.h);

  return {
    zoom: Math.min(Math.max(Math.min(byWidth, byHeight), 1), MAX_ZOOM),
    focus: { x: region.x + region.w / 2, y: region.y + region.h / 2 }
  };
}

export const isSmall = (region: Region): boolean => region.w * region.h < SMALL_AREA;

export const regionLabel = (at: number, total: number): string | null => (total > 1 ? `${at + 1} of ${total}` : null);

export function startCompare(motion: Motion): CompareState {
  if (motion === Motion.Reduced) {
    return { shown: Side.New, reveal: Reveal.Resting, holding: false };
  }

  return { shown: Side.Now, reveal: Reveal.Opening, holding: false };
}

export function beginWipe(state: CompareState): CompareState {
  if (state.reveal !== Reveal.Opening) {
    return state;
  }

  return { shown: Side.New, reveal: Reveal.Wiping, holding: false };
}

export function finishWipe(state: CompareState): CompareState {
  if (state.reveal !== Reveal.Wiping) {
    return state;
  }

  return { ...state, reveal: Reveal.Resting };
}

export function pickSide(_state: CompareState, side: Side): CompareState {
  return { shown: side, reveal: Reveal.Resting, holding: false };
}

export function holdNow(state: CompareState): CompareState {
  const shown = state.reveal === Reveal.Opening ? Side.New : state.shown;

  return { shown, reveal: Reveal.Resting, holding: true };
}

export function releaseHold(state: CompareState): CompareState {
  return { ...state, holding: false };
}

export const visibleSide = (state: CompareState): Side => (state.holding ? Side.Now : state.shown);

export function picturesKindOf(before: PictureSlot, after: PictureSlot): PicturesKind {
  if (after !== PictureSlot.Ready) {
    return PicturesKind.Missing;
  }

  return before === PictureSlot.Ready ? PicturesKind.Both : PicturesKind.NewPage;
}
