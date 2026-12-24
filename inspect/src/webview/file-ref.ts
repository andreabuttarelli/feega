import { REFERENCED_EXTENSIONS } from '../file-kind';

export type FileRef = { path: string; line?: number; endLine?: number };

export type ProseRef = { ref: FileRef; start: number; end: number };

const SOURCE_EXTENSIONS = ['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'svelte', 'vue', 'astro', 'css', 'scss', 'html', 'json', 'md', 'mdx', 'py', 'rs', 'go', 'rb', 'php', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'sh', 'yml', 'yaml', 'toml', 'sql', 'txt', 'csv', ...REFERENCED_EXTENSIONS];
const EXTENSION = SOURCE_EXTENSIONS.join('|');
const SEGMENT = '[\\w@.+\\-$\\[\\]]+';

const ANY_EXTENSION = '[A-Za-z0-9]{1,8}';
const ABSOLUTE = new RegExp(`^/(?:${SEGMENT}/)*${SEGMENT}\\.${ANY_EXTENSION}$`);
const PROSE = new RegExp(`(?<![\\w/:.@#=\\-\\\\])((?:/(?:${SEGMENT}/)*${SEGMENT}\\.${ANY_EXTENSION}|(?:${SEGMENT}/)+${SEGMENT}?\\.(?:${EXTENSION})))(?![\\w])(?::(\\d+)(?::\\d+)?)?`, 'g');
const BARE_FILE = new RegExp(`^[\\w@+\\-$\\[\\]]+(?:\\.[\\w@+\\-$\\[\\]]+)*\\.(?:${EXTENSION})$`);
const PATH_SHAPE = new RegExp(`^(?:${SEGMENT}/)*${SEGMENT}$`);
const SCHEME = /^[a-z][a-z0-9+.-]*:(?!\d)/i;
const LINE_SUFFIX = /^(.*?):(\d+)(?::\d+)?$/;
const LINE_ANCHOR = /^L(\d+)(?:C\d+)?(?:-L?(\d+)(?:C\d+)?)?$/;
const FILE_SCHEME = 'file://';
const WINDOWS_FILE = /^\/[A-Za-z]:[\\/]/;
const WINDOWS_PATH = /^[A-Za-z]:[\\/]/;

const lines = (line: number | undefined, endLine: number | undefined): Pick<FileRef, 'line' | 'endLine'> => {
  if (line === undefined) {
    return {};
  }

  return endLine === undefined || endLine === line ? { line } : { line, endLine };
};

const hasParent = (path: string): boolean => path.split('/').includes('..');

const looksLikeFile = (path: string): boolean => path.includes('/') || BARE_FILE.test(path);

const decoded = (path: string): string | null => {
  try {
    return decodeURIComponent(path);
  } catch {
    return null;
  }
};

const refOf = (target: string, accepts: (path: string) => boolean): FileRef | null => {
  const [rest, anchor] = target.split('#');
  const [, bare, suffix] = rest.match(LINE_SUFFIX) ?? [];
  const path = (bare ?? rest).replace(/^\.\//, '');
  const [, from, to] = (anchor ?? '').match(LINE_ANCHOR) ?? [];
  const line = suffix ?? from;

  if (!path || hasParent(path) || !accepts(path)) {
    return null;
  }

  return { path, ...lines(line === undefined ? undefined : Number(line), to === undefined ? undefined : Number(to)) };
};

export function linkRef(target: string): FileRef | null {
  if (target.startsWith(FILE_SCHEME)) {
    const raw = decoded(target.slice(FILE_SCHEME.length).replace(/^[^/]*/, ''));
    const path = raw !== null && WINDOWS_FILE.test(raw) ? raw.slice(1) : raw;

    return path === null ? null : refOf(path, (value) => value.startsWith('/') || WINDOWS_PATH.test(value));
  }

  if (SCHEME.test(target)) {
    return null;
  }

  return refOf(target, (path) => ABSOLUTE.test(path) || (PATH_SHAPE.test(path) && looksLikeFile(path)));
}

export function codeRef(code: string): FileRef | null {
  if (code.includes(' ') || SCHEME.test(code)) {
    return null;
  }

  return refOf(code, (path) => ABSOLUTE.test(path) || (PATH_SHAPE.test(path) && BARE_FILE.test(path.split('/').pop() ?? '')));
}

export function proseRefs(text: string): ProseRef[] {
  return [...text.matchAll(PROSE)].map((found) => ({
    ref: { path: found[1], ...lines(found[2] === undefined ? undefined : Number(found[2]), undefined) },
    start: found.index!,
    end: found.index! + found[0].length
  }));
}
