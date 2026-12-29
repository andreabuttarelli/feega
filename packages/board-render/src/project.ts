export type ReadFile = (path: string) => Promise<string | null>;

export const ENTRY_SCRIPT = /<script\b[^>]*type=["']module["'][^>]*src=["']\/?([^"']+)["']/i;
export const POSTCSS_CONFIGS = ['postcss.config.js', 'postcss.config.cjs', 'postcss.config.mjs', 'postcss.config.ts'];
export const TAILWIND_CONFIGS = ['tailwind.config.js', 'tailwind.config.cjs', 'tailwind.config.mjs', 'tailwind.config.ts'];

const EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js', '.svelte', '/index.tsx', '/index.ts', '/index.js'];
const KNOWN = /\.(tsx|ts|jsx|js|svelte|json|css)$/;
const ALIASES: [string, string][] = [['$lib/', 'src/lib/']];

export const joinPath = (...paths: string[]): string => {
  const parts: string[] = [];
  for (const part of paths.join('/').split('/')) {
    if (part === '..') {
      parts.pop();
      continue;
    }
    if (part && part !== '.') {
      parts.push(part);
    }
  }

  return parts.join('/');
};

export const dirOf = (file: string): string => file.split('/').slice(0, -1).join('/');

export const hashOf = (text: string): string => {
  let hash = 5381;
  for (const char of text) {
    hash = ((hash << 5) + hash + char.charCodeAt(0)) | 0;
  }

  return (hash >>> 0).toString(36);
};

export async function firstOf(read: ReadFile, paths: string[]): Promise<{ path: string; text: string } | null> {
  for (const path of paths) {
    const text = await read(path);
    if (text !== null) {
      return { path, text };
    }
  }

  return null;
}

export const candidatesOf = (base: string): string[] => (KNOWN.test(base) ? [base] : EXTENSIONS.map((extension) => `${base}${extension}`));

export function baseOf(spec: string, from: string): string | null {
  if (spec.startsWith('.')) {
    return joinPath(dirOf(from), spec);
  }
  const alias = ALIASES.find(([prefix]) => spec.startsWith(prefix));

  return alias ? alias[1] + spec.slice(alias[0].length) : null;
}
