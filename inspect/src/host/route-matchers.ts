import { readFile, readdir } from 'node:fs/promises';
import { join, parse } from 'node:path';
import { runInNewContext } from 'node:vm';
import { matchRoute } from '../route-match';

export enum Verdict {
  Accepts = 'accepts',
  Rejects = 'rejects',
  Unknown = 'unknown'
}

const PARAMS_DIR = 'src/params';
const MATCHER_FILE = /\.(ts|js|mjs)$/;
const MATCHER_REF = /\[\[?([^\].=]+)=([^\]]+)\]\]?/g;
const RUNTIME_IMPORT = /^\s*import\s+(?!type\b)/m;
const TYPE_IMPORT = /^\s*import\s+type\b[^;]*;?\s*$/gm;
const TYPE_ANNOTATION = /:\s*[A-Za-z_][\w<>[\]| ]*(?=\s*[,)=])/g;
const EXPORT_MATCH = /export\s+(?:const|function)\s+match\b/;
const EXPORT_CONST = /export\s+const\s+match\b/;
const EXPORT_FUNCTION = /export\s+function\s+match\b/;
const MATCHER_TIMEOUT_MS = 100;

type Predicate = (value: string) => boolean;

export const matcherNames = (route: string): Record<string, string> => Object.fromEntries([...route.matchAll(MATCHER_REF)].map(([, param, matcher]) => [param, matcher]));

function predicateOf(text: string): Predicate | null {
  if (RUNTIME_IMPORT.test(text) || !EXPORT_MATCH.test(text)) {
    return null;
  }
  const plain = text
    .replace(TYPE_IMPORT, '')
    .replace(TYPE_ANNOTATION, '')
    .replace(EXPORT_CONST, 'const match')
    .replace(EXPORT_FUNCTION, 'function match');
  try {
    const match = runInNewContext(`${plain}\n;match`, Object.create(null), { timeout: MATCHER_TIMEOUT_MS }) as Predicate;
    if (typeof match !== 'function') {
      return null;
    }
    runInNewContext('match(value)', { match, value: '' }, { timeout: MATCHER_TIMEOUT_MS });

    return (value) => Boolean(runInNewContext('match(value)', { match, value }, { timeout: MATCHER_TIMEOUT_MS }));
  } catch {
    return null;
  }
}

export async function matchersOf(appRoot: string): Promise<(route: string, path: string) => Verdict> {
  const names = (await readdir(join(appRoot, PARAMS_DIR)).catch(() => [])).filter((file) => MATCHER_FILE.test(file));
  const predicates = new Map<string, Predicate | null>();
  for (const file of names) {
    predicates.set(parse(file).name, predicateOf(await readFile(join(appRoot, PARAMS_DIR, file), 'utf8').catch(() => '')));
  }

  return (route, path) => {
    const named = Object.entries(matcherNames(route));
    const values = matchRoute(route, path);
    if (named.length === 0 || values === null) {
      return values === null ? Verdict.Rejects : Verdict.Accepts;
    }
    const verdicts = named.map(([param, matcher]) => {
      const predicate = predicates.get(matcher);
      if (!predicate) {
        return Verdict.Unknown;
      }
      try {
        return predicate(values[param]) ? Verdict.Accepts : Verdict.Rejects;
      } catch {
        return Verdict.Unknown;
      }
    });

    return verdicts.includes(Verdict.Rejects) ? Verdict.Rejects : verdicts.includes(Verdict.Unknown) ? Verdict.Unknown : Verdict.Accepts;
  };
}
