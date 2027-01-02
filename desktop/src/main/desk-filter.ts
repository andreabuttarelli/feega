import { addSelection, cleanName, emptyFilter, filterOn, foldersFor, resolveNamed, restoreSelection, removeSelection, renameSelection, selectOnly, toggleFilter, type FilterProject, type NamedSelection, type ProjectFilterState } from '../../../inspect/src/webview/project-filter';
import { DeskAct } from '../../../inspect/src/webview/project-menu';

export type FilterState = { filter: ProjectFilterState; selections: NamedSelection[] };

export type FilterChange = FilterState & { filterChanged: boolean; selectionsChanged: boolean };

export type FrontTarget = { kind: 'activate'; key: string } | { kind: 'open'; key: string; folder: string };

const SAME = (a: ProjectFilterState, b: ProjectFilterState): boolean => JSON.stringify(a) === JSON.stringify(b);

const parseFolders = (raw: string | undefined): string[] => {
  try {
    const value = JSON.parse(raw ?? '[]');

    return Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : [];
  } catch {
    return [];
  }
};

export const applyFilterAct = (current: FilterState, act: DeskAct, key = '', chat = '', projects: FilterProject[], alive: (folder: string) => boolean = () => true): FilterChange | null => {
  const { filter, selections } = current;
  const projectOf = () => projects.find((project) => project.key === key);
  if (act === DeskAct.FilterAll) {
    const next = emptyFilter();

    return { filter: next, selections, filterChanged: !SAME(next, filter), selectionsChanged: false };
  }
  if (act === DeskAct.FilterOnly) {
    const project = projectOf();
    if (!project) {
      return null;
    }
    const next = selectOnly(project);

    return { filter: next, selections, filterChanged: !SAME(next, filter), selectionsChanged: false };
  }
  if (act === DeskAct.FilterToggle) {
    const project = projectOf();
    if (!project) {
      return null;
    }
    const next = toggleFilter(filter, project, projects);

    return { filter: next, selections, filterChanged: !SAME(next, filter), selectionsChanged: false };
  }
  if (act === DeskAct.FilterNamed) {
    const found = selections.find((selection) => selection.name === key);
    if (!found) {
      return null;
    }
    const next = resolveNamed(found, projects, alive);

    return { filter: next, selections, filterChanged: !SAME(next, filter), selectionsChanged: false };
  }
  if (act === DeskAct.FilterSave) {
    const nextSelections = addSelection(selections, key, filter, projects);
    if (!nextSelections) {
      return null;
    }
    const next = { ...filter, name: cleanName(key), folders: foldersFor(filter.keys, projects) };

    return { filter: next, selections: nextSelections, filterChanged: !SAME(next, filter), selectionsChanged: true };
  }
  if (act === DeskAct.FilterRename) {
    const nextSelections = renameSelection(selections, key, chat);
    if (!nextSelections) {
      return null;
    }
    const next = filter.name === key ? { ...filter, name: cleanName(chat) } : filter;

    return { filter: next, selections: nextSelections, filterChanged: !SAME(next, filter), selectionsChanged: true };
  }
  if (act === DeskAct.FilterDelete) {
    const nextSelections = removeSelection(selections, key);
    const next = filter.name === key ? { ...filter, name: null } : filter;

    return { filter: next, selections: nextSelections, filterChanged: !SAME(next, filter), selectionsChanged: selections.length !== nextSelections.length };
  }
  if (act === DeskAct.FilterRestore) {
    const nextSelections = restoreSelection(selections, key, parseFolders(chat));
    if (!nextSelections) {
      return null;
    }

    return { filter, selections: nextSelections, filterChanged: false, selectionsChanged: true };
  }

  return null;
};

export const frontOf = (filter: ProjectFilterState, projects: FilterProject[], open: (key: string) => boolean, alive: (folder: string) => boolean = () => true): FrontTarget | null => {
  if (!filterOn(filter)) {
    return null;
  }
  const chosen = projects.filter((project) => filter.keys.includes(project.key) && (!project.folder || alive(project.folder)));
  const openOne = chosen.find((project) => open(project.key));
  if (openOne) {
    return { kind: 'activate', key: openOne.key };
  }
  const recent = chosen.filter((project) => project.folder).sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0];
  if (recent?.folder) {
    return { kind: 'open', key: recent.key, folder: recent.folder };
  }

  return null;
};

export const filterProjects = (projects: { key: string; name: string; folder?: string | null; at?: number; kind?: string }[]): FilterProject[] =>
  projects.map((project) => ({ key: project.key, name: project.name, folder: project.folder ?? null, at: project.at ?? 0, kind: project.kind }));

export const recoverProjectFilter = (filter: ProjectFilterState, projects: FilterProject[], alive: (folder: string) => boolean = () => true, selections: NamedSelection[] = []): ProjectFilterState => {
  if (!filterOn(filter)) {
    return filter;
  }
  const keys = [...new Set(filter.folders.filter(alive).flatMap((folder) => {
    const found = projects.find((project) => project.folder === folder);

    return found ? [found.key] : [];
  }))];
  const named = filter.name && selections.some((selection) => selection.name === filter.name) ? filter.name : null;
  if (keys.length === 0) {
    return emptyFilter();
  }

  return { keys, folders: foldersFor(keys, projects), name: named };
};
