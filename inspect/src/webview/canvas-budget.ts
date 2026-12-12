export type Sample = { fps: number; longTasks: number; heapRatio: number | null };

export enum Verdict {
  Grow = 'grow',
  Hold = 'hold',
  Shrink = 'shrink'
}

export const BUDGET = { wave: 4, ceiling: 24, growFps: 50, shrinkFps: 30, shrinkLongTasks: 3, growHeap: 0.6, shrinkHeap: 0.85 };

export const verdictOf = ({ fps, longTasks, heapRatio }: Sample): Verdict => {
  const heap = heapRatio ?? 0;
  if (fps < BUDGET.shrinkFps || longTasks >= BUDGET.shrinkLongTasks || heap >= BUDGET.shrinkHeap) {
    return Verdict.Shrink;
  }

  return fps >= BUDGET.growFps && longTasks === 0 && heap < BUDGET.growHeap ? Verdict.Grow : Verdict.Hold;
};

const STEP: Record<Verdict, number> = { [Verdict.Grow]: BUDGET.wave, [Verdict.Hold]: 0, [Verdict.Shrink]: -BUDGET.wave };

export const nextBudget = (current: number, sample: Sample): number => Math.min(BUDGET.ceiling, Math.max(BUDGET.wave, current + STEP[verdictOf(sample)]));
