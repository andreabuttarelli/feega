export type BadgeParts = { permissions: number; reports: Map<string, number> };

export const badgeCount = ({ permissions, reports }: BadgeParts) => [...reports.values()].reduce((sum, count) => sum + count, permissions);

export function dockBadge(apply: (count: number) => void) {
  const parts: BadgeParts = { permissions: 0, reports: new Map() };

  const push = () => apply(badgeCount(parts));

  return {
    permissions: (count: number) => {
      parts.permissions = count;
      push();
    },
    report: (tab: string, count: number) => {
      parts.reports.set(tab, count);
      push();
    },
    closed: (tab: string) => {
      parts.reports.delete(tab);
      push();
    }
  };
}
