const nameOf = (folder: string): string => folder.split('/').filter(Boolean).at(-1) ?? '';

export function projectDirOf(project: string | undefined, roots: string[]): string | undefined {
  if (!project) {
    return undefined;
  }

  return roots.find((folder) => nameOf(folder) === project);
}
