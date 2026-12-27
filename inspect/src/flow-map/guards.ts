import type { ProjectFiles } from './files';
import { dirOf, type Framework, type GuardFile, type PageSource } from './framework';
import { blanked, refsOf } from './refs';
import { EdgeKind } from './types';

export type Guard = { target: string; file: string; line: number; applies: (page: PageSource) => boolean };

const LOGIN = /\/(log-?in|sign-?in|sign_in)\b|^\/auth$/;
const NEGATIVE_IF = /if\s*\([^)]*(!|==\s*null|===\s*(null|undefined)|\bno[A-Z])/;
const PREFIX = /startsWith\(\s*['"](\/[^'"]*)['"]/g;
const SOME = /\b(\w+)\.some\(/g;
const PATH_LITERAL = /['"](\/[^'"]*)['"]/g;
const CONDITION_LINES = 4;
const PREFIX_LINES = 6;

const linesBefore = (lines: string[], line: number, count: number): string => lines.slice(Math.max(0, line - count), line).join('\n');

const scopes: Record<GuardFile['scope'], (guard: GuardFile, lines: string[], line: number) => ((page: PageSource) => boolean) | null> = {
  subtree: (guard) => (page) => guard.dir === '.' || page.file.startsWith(`${guard.dir}/`),
  page: (guard) => (page) => dirOf(page.file) === guard.dir,
  prefixes: (_, lines, line) => {
    const near = linesBefore(lines, line, PREFIX_LINES);
    const listed = [...near.matchAll(SOME)].flatMap((match) => [...(new RegExp(String.raw`(?:const|let)\s+${match[1]}\s*(?::[^=]+)?=\s*\[([^\]]*)\]`).exec(lines.join('\n'))?.[1] ?? '').matchAll(PATH_LITERAL)].map((one) => one[1]));
    const prefixes = [...[...near.matchAll(PREFIX)].map((match) => match[1]), ...listed];

    return prefixes.length === 0 ? null : (page) => prefixes.some((prefix) => page.route === prefix || page.route.startsWith(`${prefix}/`));
  }
};

export function guardsOf(files: ProjectFiles, framework: Framework, routes: string[]): { guards: Guard[]; consumed: Set<string> } {
  const guards: Guard[] = [];
  const consumed = new Set<string>();

  for (const guard of framework.guardFiles(files)) {
    const source = files.read(guard.file);
    const lines = blanked(source).split('\n');
    for (const ref of refsOf(guard.file, source)) {
      const login = ref.kind === EdgeKind.Redirect && LOGIN.test(ref.to) && routes.includes(ref.to);
      if (!login || !NEGATIVE_IF.test(linesBefore(lines, ref.line, CONDITION_LINES) + lines[ref.line - 1])) {
        continue;
      }
      const applies = scopes[guard.scope](guard, lines, ref.line);
      consumed.add(`${ref.file}:${ref.line}`);
      applies && guards.push({ target: ref.to, file: ref.file, line: ref.line, applies });
    }
  }

  return { guards, consumed };
}
