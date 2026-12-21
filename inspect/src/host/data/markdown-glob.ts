const GLOB = /^((?:[\w.-]+\/)*[\w.-]+)\/\*(\.mdx?)$/;

export function globOf(glob: string): { dir: string; ext: string } | null {
  const found = GLOB.exec(glob);
  const dir = found?.[1] ?? '';

  return found && !dir.split('/').some((part) => part === '..' || part === '.') ? { dir, ext: found[2] } : null;
}
