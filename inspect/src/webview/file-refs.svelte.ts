import { markdown, type FileLookup } from './ai-markdown';

const known = $state<{ resolved: Record<string, string | null> }>({ resolved: {} });
const asked = new Set<string>();

export const fileLookup: FileLookup = (path) => known.resolved[path];

export function fileRefsHeard(resolved: Record<string, string | null>) {
  known.resolved = { ...known.resolved, ...resolved };
}

export function forgetMissing() {
  const kept = Object.entries(known.resolved).filter(([, found]) => found !== null);
  Object.keys(known.resolved).forEach((path) => known.resolved[path] === null && asked.delete(path));
  known.resolved = Object.fromEntries(kept);
}

export function unaskedPaths(texts: string[]): string[] {
  const wanted = new Set<string>();
  texts.forEach((text) => markdown(text, (path) => (wanted.add(path), undefined)));
  const fresh = [...wanted].filter((path) => !asked.has(path));
  fresh.forEach((path) => asked.add(path));

  return fresh;
}
