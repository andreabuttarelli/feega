const EDGE_PX = 18;

type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

const cut = ({ left, top, right, bottom }: Box): string => {
  const r = EDGE_PX;

  return `M${left} ${top}H${right}V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}H${left + r}A${r} ${r} 0 0 1 ${left} ${bottom - r}Z`;
};

export function openWindow(frame: HTMLElement, stage: HTMLElement, all: boolean) {
  frame.style.clipPath = all ? 'none' : `path('${cut(stage.getBoundingClientRect())}')`;
}
