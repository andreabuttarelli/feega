export enum Act {
  Click = 'click',
  Hover = 'hover'
}

export const PATH_SETTLE_MS = 600;

export type PathStep = { src: string | null; nth: number; act: Act; role?: string | null; name?: string; opens?: string };

type Chained = { id: string; parent: string | null; step: PathStep | null };

export function pathOf(branches: Chained[], id: string): PathStep[] | null {
  const path: PathStep[] = [];

  for (let at: string | null = id; at !== null; ) {
    const one = branches.find((b) => b.id === at);
    if (!one?.step) {
      return null;
    }
    path.unshift(one.step);
    at = one.parent;
  }

  return path;
}
