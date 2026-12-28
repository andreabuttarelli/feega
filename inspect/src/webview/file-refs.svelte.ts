import { markdown, type FileLookup } from './ai-markdown';
import { forgetMissingRefs } from './git-refs.svelte';

const known = $state<{ resolved: Record<string, string | null> }>({ resolved: {} });
const asked = new Set<string>();

export const fileLookup: FileLookup = (path) => known.resolved[path];

export function fileRefsHeard(resolved: Record<string, string | null>) {
  known.resolved = { ...known.resolved, ...resolved };
}

export function forgetMissing() {
  forgetMissingRefs();
  const kept = Object.entries(known.resolved).filter(([, found]) => found !== null);
  Object.keys(known.resolved).forEach((path) => known.resolved[path] === null && asked.delete(path));
  known.resolved = Object.fromEntries(kept);
}

export type ArtifactBytes = { mimeType: string; data: string };

const loaded = $state<{ bytes: Record<string, ArtifactBytes | null> }>({ bytes: {} });
const requested = new Set<string>();

export const artifactBytes = (path: string): ArtifactBytes | null | undefined => loaded.bytes[path];

export function artifactHeard(path: string, artifact: ArtifactBytes | null) {
  loaded.bytes = { ...loaded.bytes, [path]: artifact };
}

export function unaskedArtifacts(paths: string[]): string[] {
  const fresh = paths.filter((path) => !requested.has(path));
  fresh.forEach((path) => requested.add(path));

  return fresh;
}

export function unaskedPaths(texts: string[]): string[] {
  const wanted = new Set<string>();
  texts.forEach((text) => markdown(text, (path) => (wanted.add(path), undefined)));

  return unaskedFiles([...wanted]);
}

export function unaskedFiles(paths: string[]): string[] {
  const fresh = [...new Set(paths)].filter((path) => !asked.has(path));
  fresh.forEach((path) => asked.add(path));

  return fresh;
}
