export type HostProject = { key: string; name: string; open: boolean };

export const HOST_PROJECTS_MAX = 50;
export const HOST_PROJECT_NAME_MAX = 120;

const PROJECT_KEY = /^[0-9a-f]{16}$/;
const FIELDS = ['key', 'name', 'open'] as const;

export const isHostProjectKey = (value: unknown): value is string => typeof value === 'string' && PROJECT_KEY.test(value);

const isEntry = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

const hasFields = (entry: Record<string, unknown>): boolean => Object.keys(entry).length === FIELDS.length && FIELDS.every((field) => Object.hasOwn(entry, field));

const entryOf = (raw: unknown, seen: Set<string>): HostProject | null => {
  if (!isEntry(raw) || !hasFields(raw)) {
    return null;
  }
  const { key, name, open } = raw;
  if (typeof key !== 'string' || !PROJECT_KEY.test(key) || seen.has(key)) {
    return null;
  }
  if (typeof name !== 'string' || name.length === 0 || name.length > HOST_PROJECT_NAME_MAX) {
    return null;
  }
  if (typeof open !== 'boolean') {
    return null;
  }
  seen.add(key);

  return { key, name, open };
};

export function parseHostProjects(raw: unknown): HostProject[] | null {
  if (!Array.isArray(raw) || raw.length > HOST_PROJECTS_MAX) {
    return null;
  }
  const seen = new Set<string>();
  const projects: HostProject[] = [];
  for (const entry of raw) {
    const project = entryOf(entry, seen);
    if (!project) {
      return null;
    }
    projects.push(project);
  }

  return projects;
}

export const storedHostProjects = (raw: unknown): HostProject[] => parseHostProjects(raw) ?? [];
