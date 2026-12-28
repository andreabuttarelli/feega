export type Region = { x: number; y: number; w: number; h: number };

export enum ChangeShape {
  Replaced = 'replaced',
  Text = 'text',
  NewPage = 'new-page'
}

export type PageDiff = { shape: ChangeShape.Replaced; regions: Region[] } | { shape: ChangeShape.Text; was: string; now: string } | { shape: ChangeShape.NewPage };

export type View = { width: number; height: number };

export type Frame = { zoom: number; focus: { x: number; y: number } };

const MAX_ZOOM = 2.4;
const FILL = 0.8;
const SMALL_AREA = 0.08;

export function frameOf(region: Region, view: View, pageAspect: number): Frame {
  const byWidth = FILL / region.w;
  const byHeight = (FILL * view.height * pageAspect) / (view.width * region.h);

  return { zoom: Math.min(Math.max(Math.min(byWidth, byHeight), 1), MAX_ZOOM), focus: { x: region.x + region.w / 2, y: region.y + region.h / 2 } };
}

export const isSmall = (region: Region): boolean => region.w * region.h < SMALL_AREA;

export const regionLabel = (at: number, total: number): string | null => (total > 1 ? `${at + 1} of ${total}` : null);
