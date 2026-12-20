const DECLARED = /export\s+(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|export\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)|\bexports\.([A-Za-z_$][\w$]*)\s*=/g;
const LISTED = /export\s*\{([^}]*)\}/g;
const COMMONJS = /module\.exports\s*=\s*\{([^}]*)\}/g;
const DEFAULT = 'default';

const aliasOf = (entry: string) => entry.trim().split(/\s+as\s+/).at(-1)!.split(':')[0].trim();

export function namesOf(source: string): string[] {
  const names = new Set<string>();
  for (const match of source.matchAll(DECLARED)) {
    names.add(match[1] ?? match[2] ?? match[3]);
  }
  for (const match of [...source.matchAll(LISTED), ...source.matchAll(COMMONJS)]) {
    match[1].split(',').map(aliasOf).filter(Boolean).forEach((name) => names.add(name));
  }
  names.delete(DEFAULT);

  return [...names].sort();
}
