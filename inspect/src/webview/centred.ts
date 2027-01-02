type Span = { left: number; right: number };

const MARGIN_PX = 8;
const UNCLIPPED = 'visible';

export const shiftOf = (box: Span, room: Span): number => {
  if (box.left < room.left + MARGIN_PX) {
    return room.left + MARGIN_PX - box.left;
  }
  if (box.right > room.right - MARGIN_PX) {
    return room.right - MARGIN_PX - box.right;
  }

  return 0;
};

function roomOf(node: HTMLElement): Span {
  const room = { left: 0, right: window.innerWidth };
  for (let around = node.parentElement; around; around = around.parentElement) {
    if (getComputedStyle(around).overflowX === UNCLIPPED) {
      continue;
    }
    const { left, right } = around.getBoundingClientRect();
    room.left = Math.max(room.left, left);
    room.right = Math.min(room.right, right);
  }

  return room;
}

export function centred(node: HTMLElement) {
  const fit = () => {
    node.style.translate = '-50% 0';
    node.style.translate = `calc(-50% + ${shiftOf(node.getBoundingClientRect(), roomOf(node))}px) 0`;
  };
  fit();
  const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
  watch?.observe(node);
  window.addEventListener('resize', fit);

  return {
    destroy() {
      watch?.disconnect();
      window.removeEventListener('resize', fit);
    }
  };
}
