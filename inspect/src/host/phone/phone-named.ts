import { isAbsolute, relative, sep } from 'node:path';
import { ItemKind, type Item } from '../ai/transcript';

const PARENT = '..';
const DOT_SLASH = /^\.\//;

const relativeTo = (root: string, path: string): string => {
  const plain = path.replace(DOT_SLASH, '');
  if (!isAbsolute(plain)) {
    return plain;
  }

  const way = relative(root, plain);

  return way === PARENT || way.startsWith(`${PARENT}${sep}`) || isAbsolute(way) ? plain : way;
};

const escaped = (path: string): string => path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const mentions = (text: string, forms: string[]): boolean => forms.some((form) => new RegExp(`(?<![\\w./-])${escaped(form)}(?![\\w-]|\\.\\w)`).test(text));

const wordsOf = (item: Item): string[] => {
  if (item.kind === ItemKind.Agent || item.kind === ItemKind.User) {
    return [item.text];
  }
  if (item.kind !== ItemKind.Tool) {
    return [];
  }

  return [...(item.tool.paths ?? []), ...item.tool.diffs.map((diff) => diff.path)];
};

export function namedInChat(items: Item[], path: string, root: string): boolean {
  const own = relativeTo(root, path);
  const forms = [own, `${root}${sep}${own}`];
  const asked = isAbsolute(path) ? [path, ...forms] : forms;

  return items.some((item) => wordsOf(item).some((words) => mentions(words, asked) || asked.includes(relativeTo(root, words))));
}
