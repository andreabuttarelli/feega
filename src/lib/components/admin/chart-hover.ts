const KEY_STEPS: Record<string, (index: number | null, count: number) => number> = {
  ArrowRight: (index) => (index === null ? 0 : index + 1),
  ArrowLeft: (index, count) => (index === null ? count - 1 : index - 1),
  Home: () => 0,
  End: (_index, count) => count - 1
};

export const TIP_GAP = 12;

export function nearestIndex(xs: number[], x: number) {
  if (!xs.length) {
    return null;
  }

  let best = 0;

  for (let index = 1; index < xs.length; index += 1) {
    if (Math.abs(xs[index] - x) < Math.abs(xs[best] - x)) {
      best = index;
    }
  }

  return best;
}

export function stepIndex(index: number | null, key: string, count: number) {
  const step = KEY_STEPS[key];

  if (!count) {
    return null;
  }

  if (!step) {
    return index;
  }

  return Math.min(count - 1, Math.max(0, step(index, count)));
}

export function placeTooltip(anchor: number, width: number, bounds: number) {
  const rightRoom = bounds - anchor - TIP_GAP;
  const leftRoom = anchor - TIP_GAP;
  const side = rightRoom >= width || (leftRoom < width && rightRoom >= leftRoom) ? 'right' : 'left';
  const wanted = side === 'right' ? anchor + TIP_GAP : anchor - TIP_GAP - width;

  return { left: Math.min(Math.max(0, wanted), Math.max(0, bounds - width)), side };
}

export function centerTooltip(anchor: number, width: number, bounds: number) {
  return Math.min(Math.max(0, anchor - width / 2), Math.max(0, bounds - width));
}
