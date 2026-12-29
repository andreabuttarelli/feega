export enum Edge {
  Start = 'start',
  End = 'end'
}

export type Extent = { scrollLeft: number; clientWidth: number; scrollWidth: number };
export type Span = { left: number; right: number };

const ROUNDING_PX = 1;
const DRAG_PX = 5;

export const edgesOf = ({ scrollLeft, clientWidth, scrollWidth }: Extent): Record<Edge, boolean> => ({
  [Edge.Start]: scrollLeft > ROUNDING_PX,
  [Edge.End]: scrollLeft + clientWidth < scrollWidth - ROUNDING_PX
});

export function stepTo(tabs: Span[], scrollLeft: number, clientWidth: number, edge: Edge): number {
  if (edge === Edge.End) {
    const next = tabs.find((tab) => tab.right > scrollLeft + clientWidth + ROUNDING_PX);

    return next ? next.right - clientWidth : scrollLeft;
  }
  const previous = [...tabs].reverse().find((tab) => tab.left < scrollLeft - ROUNDING_PX);

  return previous ? previous.left : scrollLeft;
}

export const dragged = (from: number, to: number): boolean => Math.abs(to - from) > DRAG_PX;

type Boxed = { getBoundingClientRect: () => Span };

export function revealTab(strip: Boxed & { scrollLeft: number }, tab: Boxed): void {
  const view = strip.getBoundingClientRect();
  const { left, right } = tab.getBoundingClientRect();

  strip.scrollLeft += Math.min(0, left - view.left) + Math.max(0, right - view.right);
}

export function fadesOf(extent: Extent, view: Span, open: Span | null, max: number): Record<Edge, number> {
  const hidden = { [Edge.Start]: extent.scrollLeft, [Edge.End]: extent.scrollWidth - extent.clientWidth - extent.scrollLeft };
  const clear = { [Edge.Start]: open ? open.left - view.left : max, [Edge.End]: open ? view.right - open.right : max };
  const fade = (edge: Edge) => (hidden[edge] > ROUNDING_PX ? Math.max(0, Math.min(max, hidden[edge], clear[edge])) : 0);

  return { [Edge.Start]: fade(Edge.Start), [Edge.End]: fade(Edge.End) };
}
