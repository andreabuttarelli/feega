import { offsetOf, openTagEnd, type LiveAt } from './class-patch';
import { elementRange } from './element-range';
import type { ReadFile } from './files';
import { literalText, type LiteralWritten } from './literal-text';
import { UNTRACKED_ELEMENT } from './refusal';

const PROPS_SPREAD = /\{\s*\.\.\.\s*[\w.]+\s*\}/;
const CHILDREN_SLOT = /^\s*\{\s*(?:props\.)?children\s*\}\s*$/;
const COMPONENT_DECLARATION = /(?:function\s+|(?:const|let|var)\s+)([A-Z]\w*)\b/g;
const EXPRESSION_OR_TAG = /[{}<]/;

type Site = { at: LiveAt };

const collapse = (text: string) => text.trim().replace(/\s+/g, ' ');

function atOffset(text: string, offset: number, file: string): LiveAt {
  const before = text.slice(0, offset).split('\n');
  return { file, line: before.length, col: before[before.length - 1].length + 1 };
}

function takesChildren(text: string, start: number): boolean {
  const end = openTagEnd(text, start);
  const open = text.slice(start, end + 1);
  if (open.endsWith('/>')) {
    return PROPS_SPREAD.test(open);
  }
  const range = elementRange(text, start);
  return range !== null && text[range.openEnd - 1] !== '/' && CHILDREN_SLOT.test(text.slice(range.openEnd + 1, range.closeStart));
}

export function componentAt(text: string, start: number): string | null {
  const names = [...text.slice(0, start).matchAll(COMPONENT_DECLARATION)];
  return names.length ? names[names.length - 1][1] : null;
}

function sitesIn(text: string, file: string, name: string, was: string): Site[] {
  const sites: Site[] = [];
  for (const found of text.matchAll(new RegExp(`<${name}(?=[\\s>/])`, 'g'))) {
    const range = elementRange(text, found.index);
    const inner = range === null || text[range.openEnd - 1] === '/' ? null : text.slice(range.openEnd + 1, range.closeStart);
    if (inner !== null && !EXPRESSION_OR_TAG.test(inner) && collapse(inner) === collapse(was)) {
      sites.push({ at: atOffset(text, found.index, file) });
    }
  }
  return sites;
}

export async function callSiteText(read: ReadFile, usersOf: () => Promise<string[]>, at: LiveAt, value: string, was: string | undefined): Promise<LiteralWritten | null> {
  const source = await read(at.file);
  const start = source === null ? -1 : offsetOf(source, at);
  if (was === undefined || start < 0 || source![start] !== '<' || !takesChildren(source!, start)) {
    return null;
  }

  const name = componentAt(source!, start);
  if (!name) {
    return null;
  }

  const files = [...new Set([at.file, ...(await usersOf())])];
  const texts = await Promise.all(files.map(async (file) => ({ file, text: await read(file) })));
  const sites = texts.flatMap(({ file, text }) => (text === null ? [] : sitesIn(text, file, name, was)));
  if (sites.length === 0) {
    return { ok: false, reason: `${at.file}:${at.line}: ${UNTRACKED_ELEMENT}` };
  }
  if (sites.length > 1) {
    const where = sites.map(({ at: site }) => `${site.file}:${site.line}`).join(', ');
    return { ok: false, reason: `This text is written in ${sites.length} places (${where}). Edit it in one of them.` };
  }
  return literalText(read, sites[0].at, value, was);
}
