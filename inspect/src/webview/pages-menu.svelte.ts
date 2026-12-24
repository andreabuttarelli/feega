export type PageEntry = { route: string; label: string };

export type FolderGroup = { folder: string | null; entries: PageEntry[] };

export const pageActions = $state<{ open: (route: string) => void; create: (route: string) => void }>({ open: () => undefined, create: () => undefined });

export function typedRoute(query: string): string | null {
  const text = query.trim();

  return text.startsWith('/') ? text : null;
}

export function folderGroups(entries: PageEntry[]): FolderGroup[] {
  const groups = new Map<string | null, PageEntry[]>();
  for (const entry of entries) {
    const parts = entry.route.split('/').filter(Boolean);
    const folder = parts.length > 1 ? parts[0] : null;
    groups.set(folder, [...(groups.get(folder) ?? []), entry]);
  }

  return [...groups].map(([folder, list]) => ({ folder, entries: list })).sort((a, b) => (a.folder === null ? -1 : b.folder === null ? 1 : a.folder.localeCompare(b.folder)));
}
