import type { CheckReport } from './site-issues';

export type PageTitle = { route: string; text: string; size: number | null; weight: number | null };

export type TitleGroup = { size: number; weight: number; titles: PageTitle[] };

export type Heard = { route: string; report: CheckReport };

const measured = (title: PageTitle): title is PageTitle & { size: number; weight: number } => title.size !== null && title.weight !== null;

export function titlesOf(heard: Record<string, Heard>): PageTitle[] {
  const widest = new Map<string, Heard>();
  for (const one of Object.values(heard)) {
    const kept = widest.get(one.route);
    if (!kept || one.report.viewport.w > kept.report.viewport.w) {
      widest.set(one.route, one);
    }
  }

  return [...widest.values()].flatMap(({ route, report }) => {
    const first = report.design?.titles[0];

    return first ? [{ route, text: first.text, size: first.size ?? null, weight: first.weight ?? null }] : [];
  });
}

export function groupsOf(titles: PageTitle[]): TitleGroup[] {
  const groups = new Map<string, TitleGroup>();
  for (const title of titles.filter(measured)) {
    const key = `${title.size}/${title.weight}`;
    const group = groups.get(key) ?? { size: title.size, weight: title.weight, titles: [] };
    group.titles.push(title);
    groups.set(key, group);
  }

  return [...groups.values()].sort((a, b) => b.titles.length - a.titles.length);
}

export function mismatchedOf(titles: PageTitle[]): number {
  const groups = groupsOf(titles);
  const total = groups.reduce((sum, group) => sum + group.titles.length, 0);

  return groups.length === 0 ? 0 : total - groups[0].titles.length;
}

export const mismatchLine = (titles: PageTitle[]): string | null => {
  const wrong = mismatchedOf(titles);
  const total = titles.filter(measured).length;
  if (wrong === 0) {
    return null;
  }

  return `${wrong} of ${total} page titles do not match`;
};

const TAB_NAME_MAX = 24;
const HOME = '/';

export const tabNamesOf = (titles: PageTitle[]): Record<string, string> => Object.fromEntries(titles.filter((one) => one.route !== HOME && one.text.length <= TAB_NAME_MAX).map((one) => [one.route, one.text]));
