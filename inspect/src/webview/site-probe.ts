export const PROBE = { width: 390, height: 844, timeoutMs: 15000, gapMs: 400 };

export type ProbePage = { route: string; target: string | null };

export function probeOrder(pages: ProbePage[], phoned: string[], changed: string[]): string[] {
  const todo = pages.filter((page) => page.target !== null && !phoned.includes(page.route)).map((page) => page.route);

  return [...todo.filter((route) => changed.includes(route)), ...todo.filter((route) => !changed.includes(route))];
}
