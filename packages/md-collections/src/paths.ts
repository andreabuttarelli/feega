const IGNORED = /(^|\/)(node_modules|\.git|dist|build|out|\.next|\.astro|\.svelte-kit|\.nuxt|\.output|\.vercel|\.turbo|coverage)\//;
const MARKDOWN = /\.(md|mdx|markdown)$/i;
const NOT_CONTENT = /^(readme|license|licence|changelog|contributing|code_of_conduct|security|agents|claude|todo)\.(md|mdx|markdown)$/i;
const FOLDER_ENTRY = /^(index|\+page|page|readme)\.(md|mdx|markdown)$/i;

export const SAMPLE_FILES = 20;

export const livePaths = (paths: string[]): string[] => paths.filter((path) => !IGNORED.test(path));

export const isMarkdown = (path: string): boolean => MARKDOWN.test(path);

export const isContentFile = (path: string): boolean => MARKDOWN.test(path) && !NOT_CONTENT.test(baseOf(path));

export const baseOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

export const dirOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

export const join = (...parts: string[]): string => parts.filter((part) => part !== '').join('/').replace(/\/+/g, '/').replace(/(^|\/)\.\//g, '$1');

export const clean = (path: string): string => path.replace(/^\.\//, '').replace(/\/$/, '');

export const under = (dir: string, path: string): boolean => dir === '' || path.startsWith(`${dir}/`);

export function slugOf(path: string): string {
  const base = baseOf(path);
  const name = base.replace(/\.(md|mdx|markdown)$/i, '');

  return FOLDER_ENTRY.test(base) ? baseOf(dirOf(path)) : name;
}

export const holderOf = (path: string): string => (FOLDER_ENTRY.test(baseOf(path)) ? dirOf(dirOf(path)) : dirOf(path));

export const staticPrefix = (pattern: string): string => {
  const segments = clean(pattern).split('/');
  const fixed = segments.slice(0, segments.findIndex((one) => /[*?{[]/.test(one)) < 0 ? segments.length : segments.findIndex((one) => /[*?{[]/.test(one)));

  return fixed.join('/');
};
