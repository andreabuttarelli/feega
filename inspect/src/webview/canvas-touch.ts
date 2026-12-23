export const EDGE_PX = 24;

const GESTURES = ['gesturestart', 'gesturechange', 'gestureend'] as const;
const EDITABLE = 'textarea, input, select, [contenteditable]';
const NOT_A_PAN = `.grip, ${EDITABLE}`;

const asElement = (target: EventTarget | null): Element | null => (target instanceof Element ? target : null);

const editable = (target: EventTarget | null): boolean => asElement(target)?.closest(EDITABLE) != null;

export function panStartsOn(target: EventTarget | null, root: Element): boolean {
  const hit = asElement(target);

  return hit !== null && root.contains(hit) && hit.closest(NOT_A_PAN) === null;
}

export function guardTouch(node: HTMLElement): () => void {
  const hold = (e: Event) => e.preventDefault();
  const move = (e: Event) => editable(e.target) || e.preventDefault();
  const start = (e: Event) => {
    const x = (e as TouchEvent).touches?.[0]?.clientX;
    const atEdge = x !== undefined && (x < EDGE_PX || x > window.innerWidth - EDGE_PX);
    atEdge && e.preventDefault();
  };
  node.addEventListener('touchmove', move, { passive: false });
  node.addEventListener('touchstart', start, { passive: false });
  GESTURES.forEach((type) => node.addEventListener(type, hold, { passive: false }));

  return () => {
    node.removeEventListener('touchmove', move);
    node.removeEventListener('touchstart', start);
    GESTURES.forEach((type) => node.removeEventListener(type, hold));
  };
}
