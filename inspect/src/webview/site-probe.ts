export const PROBE = { width: 390, height: 844, timeoutMs: 15000, gapMs: 100, idleMs: 2000, concurrency: 1 };

export type ProbePage = { route: string; target: string | null };

export function probeOrder(pages: ProbePage[], phoned: string[], changed: string[], current = ''): string[] {
  const todo = pages.filter((page) => page.target !== null && !phoned.includes(page.route)).map((page) => page.route);

  const edited = todo.filter((route) => changed.includes(route));
  const rest = todo.filter((route) => !changed.includes(route));

  return [...edited, ...rest.filter((route) => route === current), ...rest.filter((route) => route !== current)];
}

export const leftItsPage = (probeUrl: string, reportPath: string): boolean => new URL(probeUrl).pathname !== reportPath.split('?')[0];
