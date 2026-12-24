type Box = { left: number; top: number; right: number; bottom: number };
type Anchor = { getBoundingClientRect: () => DOMRect };

const GRABBED = 'button, [role="button"], input, select, [data-state]';

let panel: HTMLElement | null = null;
let touched: Element | null = null;

export const besideBox = (edge: Box, control: Box): Box => ({ left: edge.right, right: edge.right, top: control.top, bottom: control.bottom });

const rectOf = ({ left, top, right, bottom }: Box) => ({ left, top, right, bottom, x: left, y: top, width: right - left, height: bottom - top }) as DOMRect;

const anchor: Anchor = {
  getBoundingClientRect: () => {
    const edge = panel!.getBoundingClientRect();
    const control = (touched ?? panel!).getBoundingClientRect();

    return rectOf(besideBox(edge, control));
  }
};

export function trackBeside(node: HTMLElement) {
  const note = (event: Event) => {
    const target = event.target as Element | null;
    touched = target?.closest(GRABBED) ?? target;
  };
  panel = node;
  node.addEventListener('pointerdown', note, true);
  node.addEventListener('focusin', note, true);

  return {
    destroy() {
      node.removeEventListener('pointerdown', note, true);
      node.removeEventListener('focusin', note, true);
      if (panel === node) {
        panel = null;
        touched = null;
      }
    }
  };
}

type Side = 'left' | 'bottom';

export const beside = (otherwise: Side = 'left'): { side: Side | 'right'; align?: 'start'; customAnchor?: Anchor } => (panel ? { side: 'right', align: 'start', customAnchor: anchor } : { side: otherwise });
