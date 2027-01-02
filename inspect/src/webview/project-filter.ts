export type ProjectFilterState = { keys: string[]; folders: string[]; name: string | null };

export type NamedSelection = { name: string; folders: string[] };

export type FilterProject = { key: string; name?: string; folder?: string | null; at?: number; current?: boolean; kind?: string };

export type FilterChat = { project: string; state: string };

export const FILTER_NAME_MAX = 40;
export const ALL_PROJECTS = 'all projects';
export const PROJECTS_LABEL = 'projects';
export const OTHER_PROJECTS = 'other projects';

export const emptyFilter = (): ProjectFilterState => ({ keys: [], folders: [], name: null });

export const filterOn = (filter?: ProjectFilterState | null): boolean => (filter?.keys.length ?? 0) > 0;

export const inFilter = (filter: ProjectFilterState | null | undefined, key: string): boolean => !filterOn(filter) || filter!.keys.includes(key);

const unique = (items: string[]): string[] => [...new Set(items)];

const folderOf = (projects: FilterProject[], key: string): string | null => {
  const found = projects.find((project) => project.key === key);

  return found?.folder ?? (key && !found ? key : null);
};

export const foldersFor = (keys: string[], projects: FilterProject[]): string[] =>
  unique(keys.flatMap((key) => {
    const folder = folderOf(projects, key);

    return folder ? [folder] : [];
  }));

export const foldersOf = (filter: ProjectFilterState, projects: FilterProject[]): string[] => {
  const derived = foldersFor(filter.keys, projects);

  return unique(derived.length > 0 ? derived : filter.folders);
};

export const filterLabelOf = (filter: ProjectFilterState | null | undefined, projects: FilterProject[]): string => {
  if (!filterOn(filter)) {
    return ALL_PROJECTS;
  }
  if (filter!.name) {
    return filter!.name;
  }
  if (filter!.keys.length === 1) {
    const key = filter!.keys[0]!;

    return projects.find((one) => one.key === key)?.name ?? key;
  }

  return `${filter!.keys.length} ${PROJECTS_LABEL}`;
};

export const selectOnly = (project: FilterProject): ProjectFilterState => ({
  keys: [project.key],
  folders: project.folder ? [project.folder] : [],
  name: null
});

export const toggleFilter = (filter: ProjectFilterState | null | undefined, project: FilterProject, projects: FilterProject[]): ProjectFilterState => {
  const all = projects.map((one) => one.key);
  const current = filterOn(filter) ? new Set(filter!.keys) : new Set(all);
  if (current.has(project.key)) {
    current.delete(project.key);
  } else {
    current.add(project.key);
  }
  const keys = all.filter((key) => current.has(key));
  if (keys.length === 0 || keys.length === all.length) {
    return emptyFilter();
  }

  return { keys, folders: foldersFor(keys, projects), name: null };
};

export const joinFilter = (filter: ProjectFilterState | null | undefined, project: FilterProject, projects: FilterProject[]): ProjectFilterState => {
  if (!filterOn(filter) || filter!.keys.includes(project.key)) {
    return filter ?? emptyFilter();
  }
  const sameFolder = project.folder ? filter!.keys.find((key) => folderOf(projects, key) === project.folder && key !== project.key) : undefined;
  const keys = unique(sameFolder ? filter!.keys.map((key) => (key === sameFolder ? project.key : key)) : [...filter!.keys, project.key]);

  return { keys, folders: foldersFor(keys, projects), name: sameFolder ? filter!.name : null };
};

export const leaveFilter = (filter: ProjectFilterState | null | undefined, key: string, projects: FilterProject[] = []): ProjectFilterState => {
  if (!filterOn(filter) || !filter!.keys.includes(key)) {
    return filter ?? emptyFilter();
  }
  const keys = filter!.keys.filter((one) => one !== key);
  if (keys.length === 0) {
    return emptyFilter();
  }

  return { keys, folders: foldersOf({ ...filter!, keys }, projects), name: null };
};

export const replaceKey = (filter: ProjectFilterState | null | undefined, from: string, to: string, projects: FilterProject[] = []): ProjectFilterState => {
  if (!filterOn(filter) || !filter!.keys.includes(from)) {
    return filter ?? emptyFilter();
  }
  const keys = unique(filter!.keys.map((key) => (key === from ? to : key)));

  return { keys, folders: foldersOf({ ...filter!, keys }, projects), name: filter!.name };
};

export const pruneFilter = (filter: ProjectFilterState | null | undefined, projects: FilterProject[], alive: (folder: string) => boolean = () => true): ProjectFilterState => {
  if (!filterOn(filter)) {
    return emptyFilter();
  }
  const present = new Set(projects.map((project) => project.key));
  const keys = filter!.keys.filter((key) => {
    if (!present.has(key)) {
      return false;
    }
    const folder = projects.find((project) => project.key === key)?.folder;

    return !folder || alive(folder);
  });
  if (keys.length === 0) {
    return emptyFilter();
  }

  return { keys, folders: foldersFor(keys, projects), name: keys.length === filter!.keys.length ? filter!.name : null };
};

export const namedKeys = (selection: NamedSelection, projects: FilterProject[], alive: (folder: string) => boolean = () => true): string[] => {
  const folders = new Set(selection.folders.filter(alive));

  return unique(projects.filter((project) => project.folder && folders.has(project.folder)).map((project) => project.key));
};

export const resolveNamed = (selection: NamedSelection, projects: FilterProject[], alive: (folder: string) => boolean = () => true): ProjectFilterState => {
  const keys = namedKeys(selection, projects, alive);
  if (keys.length === 0) {
    return emptyFilter();
  }

  return { keys, folders: foldersFor(keys, projects), name: selection.name };
};

export const cleanName = (name: string): string => name.trim().slice(0, FILTER_NAME_MAX);

export const nameOk = (selections: NamedSelection[], name: string, current: string | null = null): boolean => {
  const clean = name.trim();
  if (!clean || clean.length > FILTER_NAME_MAX) {
    return false;
  }
  const lower = clean.toLowerCase();

  return !selections.some((selection) => selection.name.toLowerCase() === lower && selection.name !== current);
};

export const addSelection = (selections: NamedSelection[], name: string, filter: ProjectFilterState, projects: FilterProject[]): NamedSelection[] | null => {
  if (!filterOn(filter) || !nameOk(selections, name)) {
    return null;
  }
  const folders = foldersFor(filter.keys, projects);
  if (folders.length === 0) {
    return null;
  }

  return [...selections, { name: cleanName(name), folders }];
};

export const renameSelection = (selections: NamedSelection[], oldName: string, newName: string): NamedSelection[] | null => {
  const found = selections.find((selection) => selection.name === oldName);
  if (!found || !nameOk(selections, newName, oldName)) {
    return null;
  }

  return selections.map((selection) => (selection.name === oldName ? { ...selection, name: cleanName(newName) } : selection));
};

export const removeSelection = (selections: NamedSelection[], name: string): NamedSelection[] => selections.filter((selection) => selection.name !== name);

export const restoreSelection = (selections: NamedSelection[], name: string, folders: string[]): NamedSelection[] | null => {
  const restored = { name: cleanName(name), folders: unique(folders) };
  if (!restored.name || !nameOk(selections, restored.name)) {
    return null;
  }

  return [...selections, restored];
};

export const waitingOutside = (filter: ProjectFilterState | null | undefined, chats: FilterChat[]): number =>
  chats.filter((chat) => chat.state === 'waiting' && !inFilter(filter, chat.project)).length;

export const waitTip = (count: number): string => (count === 1 ? '1 chat waits in other projects' : `${count} chats wait in other projects`);

export const countOutside = <T extends { project: string }>(filter: ProjectFilterState | null | undefined, items: T[], matches: (item: T) => boolean): number =>
  items.filter((item) => !inFilter(filter, item.project) && matches(item)).length;
