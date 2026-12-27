const EDGE_PX = 18;

type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

const cut = ({ left, top, right, bottom }: Box, from: number, to: number): string => {
  const r = EDGE_PX;

  return `M${left + from} ${top}H${right - from}A${from} ${from} 0 0 1 ${right} ${top + from}V${bottom - to}A${r} ${r} 0 0 1 ${right - to} ${bottom}H${left + to}A${r} ${r} 0 0 1 ${left} ${bottom - to}V${top + from}A${from} ${from} 0 0 1 ${left + from} ${top}Z`;
};

export function openWindow(frame: HTMLElement, stage: HTMLElement, column: HTMLElement | null, all: boolean) {
  frame.style.clipPath = all ? 'none' : `path('${[cut(stage.getBoundingClientRect(), 0, EDGE_PX), ...(column ? [cut(column.getBoundingClientRect(), EDGE_PX, EDGE_PX)] : [])].join('')}')`;
}
