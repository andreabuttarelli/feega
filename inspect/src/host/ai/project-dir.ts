export const NO_PROJECT = '~none';

const nameOf = (folder: string): string => folder.split('/').filter(Boolean).at(-1) ?? '';

export function projectDirOf(project: string | undefined, roots: string[]): string | undefined {
  if (!project) {
    return undefined;
  }

  return roots.find((folder) => nameOf(folder) === project);
}

export enum Where {
  Root = 'root',
  Folder = 'folder',
  Refused = 'refused'
}

export type Placing = { kind: Where.Root } | { kind: Where.Folder; folder: string } | { kind: Where.Refused; project: string };

export function whereOf(project: string | undefined, roots: string[], free?: () => string): Placing {
  if (project === NO_PROJECT && free) {
    return { kind: Where.Folder, folder: free() };
  }

  if (!project) {
    return { kind: Where.Root };
  }

  const folder = projectDirOf(project, roots);

  return folder ? { kind: Where.Folder, folder } : { kind: Where.Refused, project };
}
