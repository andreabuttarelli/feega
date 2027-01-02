import { machineNameOf } from '../host/awake/machine-name';
import { lastSeenOf } from './last-seen';

export const NO_PROJECT = 'No project';
export const CLOUD_SECTION = 'Feega Cloud';
export const OTHER_PROJECTS = 'other projects';
export const OWN_NOTE = 'Your own agent, on this computer';
export const OWN_NOTE_THERE = 'Your own agent, on that computer';
export const CLOUD_NOTE = "Feega's AI, answers at once";
export const FIRST_PROJECTS = 5;

export enum PlaceWhere {
  Computer = 'computer',
  Cloud = 'cloud',
  Other = 'other'
}

export enum PlaceRowKind {
  Free = 'free',
  Project = 'project',
  Folder = 'folder',
  SignIn = 'sign-in',
  Plans = 'plans'
}

export type PlaceProject = { key: string; name: string; icon: string | null };
export type PlaceCloud = { id: string; name: string };

export type PlaceComputer = { id: string; name: string; online: boolean; lastSeenAt?: string | null; projects?: { key: string; name: string }[] };

export type PlaceRow =
  | { kind: PlaceRowKind.Free; where: PlaceWhere; note: string; computer?: string }
  | { kind: PlaceRowKind.Project; where: PlaceWhere; key: string; name: string; icon: string | null; computer?: string }
  | { kind: PlaceRowKind.Folder }
  | { kind: PlaceRowKind.SignIn }
  | { kind: PlaceRowKind.Plans };

export type PlaceSection = { label: string; where: PlaceWhere; rows: PlaceRow[]; computer?: string; off?: string };

export type PlaceInput = {
  computer: string;
  projects: PlaceProject[];
  cloud: PlaceCloud[];
  signedIn: boolean;
  selected?: string[];
  computers?: PlaceComputer[];
  now?: number;
};

export type PlaceChoice = { where: PlaceWhere; key?: string; name?: string; computer?: string };

export const computerOf = (platform: string | undefined): string => machineNameOf(platform ?? '');

export const placeLabel = (project: string | undefined, place: string): string => `${project ?? NO_PROJECT}, ${place}`;

const freeRow = (where: PlaceWhere, note: string): Extract<PlaceRow, { kind: PlaceRowKind.Free }> => ({ kind: PlaceRowKind.Free, where, note });

const projectRow = (project: PlaceProject, where: PlaceWhere): PlaceRow => ({ kind: PlaceRowKind.Project, where, key: project.key, name: project.name, icon: project.icon });

const cloudRows = (input: PlaceInput): PlaceRow[] => {
  if (!input.signedIn) {
    return [{ kind: PlaceRowKind.SignIn }];
  }
  if (input.cloud.length === 0) {
    return [{ kind: PlaceRowKind.Plans }];
  }

  return [freeRow(PlaceWhere.Cloud, CLOUD_NOTE), ...input.cloud.map((project) => projectRow({ key: project.id, name: project.name, icon: null }, PlaceWhere.Cloud))];
};

const distinctNames = (taken: string, computers: PlaceComputer[]): Map<string, string> => {
  const seen = new Map<string, number>([[taken, 1]]);

  return new Map(
    [...computers]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((one) => {
        const count = (seen.get(one.name) ?? 0) + 1;
        seen.set(one.name, count);

        return [one.id, count === 1 ? one.name : `${one.name} ${count}`];
      })
  );
};

const seenAt = (computer: PlaceComputer): number => Date.parse(computer.lastSeenAt ?? '') || 0;

const onFirst = (a: PlaceComputer, b: PlaceComputer): number => Number(b.online) - Number(a.online) || seenAt(b) - seenAt(a);

const otherRows = (computer: PlaceComputer): PlaceRow[] => [
  { ...freeRow(PlaceWhere.Other, OWN_NOTE_THERE), computer: computer.id },
  ...(computer.projects ?? []).map((project): PlaceRow => ({ kind: PlaceRowKind.Project, where: PlaceWhere.Other, computer: computer.id, key: project.key, name: project.name, icon: null }))
];

const otherSections = (input: PlaceInput): PlaceSection[] => {
  const computers = input.computers ?? [];
  const names = distinctNames(input.computer, computers);

  return [...computers].sort(onFirst).map((one) => ({
    label: names.get(one.id)!,
    where: PlaceWhere.Other,
    computer: one.id,
    rows: one.online ? otherRows(one) : [],
    ...(!one.online && { off: lastSeenOf(one.lastSeenAt, input.now ?? Date.now()) })
  }));
};

export function placesOf(input: PlaceInput): PlaceSection[] {
  const selected = new Set(input.selected ?? []);
  const active = selected.size > 0;
  const first = active ? input.projects.filter((project) => selected.has(project.key)) : input.projects;
  const others = active ? input.projects.filter((project) => !selected.has(project.key)) : [];
  const sections: PlaceSection[] = [
    {
      label: input.computer,
      where: PlaceWhere.Computer,
      rows: [freeRow(PlaceWhere.Computer, OWN_NOTE), ...first.map((project) => projectRow(project, PlaceWhere.Computer)), { kind: PlaceRowKind.Folder }]
    }
  ];
  if (others.length > 0) {
    sections.push({ label: OTHER_PROJECTS, where: PlaceWhere.Computer, rows: others.map((project) => projectRow(project, PlaceWhere.Computer)) });
  }
  sections.push(...otherSections(input));
  sections.push({ label: CLOUD_SECTION, where: PlaceWhere.Cloud, rows: cloudRows(input) });

  return sections;
}

const desktopRow = (row: PlaceRow): boolean => {
  if (row.kind === PlaceRowKind.Free || row.kind === PlaceRowKind.Project) {
    return row.where !== PlaceWhere.Cloud;
  }

  return true;
};

export const desktopSections = (sections: PlaceSection[]): PlaceSection[] =>
  sections.flatMap((section) => {
    const rows = section.rows.filter(desktopRow);

    return rows.length > 0 || section.off ? [{ ...section, rows }] : [];
  });

export function shownOf(rows: PlaceRow[], chosen: string | undefined): PlaceRow[] {
  const projects = rows.filter((row) => row.kind === PlaceRowKind.Project);
  if (projects.length <= FIRST_PROJECTS) {
    return rows;
  }
  const first = projects.slice(0, FIRST_PROJECTS);

  return rows.filter((row) => row.kind !== PlaceRowKind.Project || first.includes(row) || row.key === chosen);
}

export const projectCountOf = (rows: PlaceRow[]): number => rows.filter((row) => row.kind === PlaceRowKind.Project).length;

export const firstChoice = (project?: PlaceProject): PlaceChoice => (project ? { where: PlaceWhere.Computer, key: project.key, name: project.name } : { where: PlaceWhere.Computer });

export const isChosen = (row: PlaceRow, choice: PlaceChoice): boolean => {
  if (row.kind === PlaceRowKind.Free) {
    return row.where === choice.where && row.computer === choice.computer && choice.key === undefined;
  }
  if (row.kind === PlaceRowKind.Project) {
    return row.where === choice.where && row.computer === choice.computer && row.key === choice.key;
  }

  return false;
};
