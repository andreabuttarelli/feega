export type Box = { x: number; y: number; width: number; height: number };
export type CardSize = { width: number; height: number };

export enum CardSide {
  Below = 'below',
  Above = 'above'
}

export type CardSpot = { left: number; top: number; maxWidth: number; maxHeight: number; side: CardSide };

type Input = { anchor: Box; card: CardSize; view: Box };

export const CARD_MARGIN_PX = 8;
export const CARD_GAP_PX = 6;

export function anchorOf(dot: Box, element: CardSize, scale: number): Box {
  const half = dot.width / 2;
  const height = element.height * scale;

  return { x: dot.x, y: dot.y + half - height, width: Math.max(dot.width, half + element.width * scale), height: height + half };
}

export function isVisible(anchor: Box, view: Box): boolean {
  return anchor.x <= view.x + view.width && anchor.x + anchor.width >= view.x && anchor.y <= view.y + view.height && anchor.y + anchor.height >= view.y;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

function horizontal({ anchor, view }: Input, width: number): number {
  const min = view.x + CARD_MARGIN_PX;
  const max = view.x + view.width - CARD_MARGIN_PX - width;
  const flips = anchor.x + width > view.x + view.width - CARD_MARGIN_PX;

  return clamp(flips ? anchor.x + anchor.width - width : anchor.x, min, Math.max(min, max));
}

export function placeCard(input: Input): CardSpot {
  const { anchor, card, view } = input;
  const maxWidth = view.width - 2 * CARD_MARGIN_PX;
  const width = Math.min(card.width, maxWidth);
  const below = view.y + view.height - CARD_MARGIN_PX - (anchor.y + anchor.height + CARD_GAP_PX);
  const above = anchor.y - CARD_GAP_PX - (view.y + CARD_MARGIN_PX);
  const side = card.height > below && above > below ? CardSide.Above : CardSide.Below;
  const room = side === CardSide.Below ? below : above;
  const maxHeight = Math.max(0, Math.min(card.height, room));
  const wanted = side === CardSide.Below ? anchor.y + anchor.height + CARD_GAP_PX : anchor.y - CARD_GAP_PX - maxHeight;
  const top = clamp(wanted, view.y + CARD_MARGIN_PX, Math.max(view.y + CARD_MARGIN_PX, view.y + view.height - CARD_MARGIN_PX - maxHeight));

  return { left: horizontal(input, width), top, maxWidth, maxHeight, side };
}

type ParentInput = { parent: Box; card: CardSize; view: Box; top: number };
export type ParentSpot = { left: number; top: number; maxWidth: number; maxHeight: number };

export function placeInParent({ parent, card, view, top }: ParentInput): ParentSpot {
  const maxWidth = Math.max(0, view.width - 2 * CARD_MARGIN_PX);
  const width = Math.min(card.width, maxWidth);
  const minLeft = view.x + CARD_MARGIN_PX;
  const maxLeft = Math.max(minLeft, view.x + view.width - CARD_MARGIN_PX - width);
  const left = clamp(parent.x + parent.width - CARD_MARGIN_PX - width, minLeft, maxLeft);
  const minTop = view.y + CARD_MARGIN_PX;
  const wantedTop = clamp(parent.y + top, minTop, Math.max(minTop, view.y + view.height - CARD_MARGIN_PX));
  const maxHeight = Math.max(0, view.y + view.height - CARD_MARGIN_PX - wantedTop);

  return { left: left - parent.x, top: wantedTop - parent.y, maxWidth, maxHeight };
}
