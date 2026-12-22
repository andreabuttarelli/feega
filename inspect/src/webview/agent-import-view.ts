import type { FoundView } from '../agents/agent-import/found';

export const countTitle = (count: number): string => `Found ${count} ${count === 1 ? 'agent' : 'agents'}`;

export function appsLine(found: FoundView[]): string {
  const labels = [...new Set(found.map((each) => each.appLabel))];
  if (labels.length < 2) {
    return labels.join('');
  }

  return `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;
}
