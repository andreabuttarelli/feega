import { Library, INLANG_PATTERN_KEY, INLANG_SETTINGS, RULES, type Rule } from './i18n-library';

export type ProjectFiles = {
  read: (path: string) => Promise<string | null>;
  paths: () => Promise<string[]>;
};

export type MessageFile = { path: string; locale: string; namespace: string | null; library: Library };

const LOCALE_TOKEN = '{locale}';
const NAMESPACE_TOKEN = '{ns}';
const SPECIALS = /[.*+?^${}()|[\]\\]/g;

function matcherOf(layout: string): RegExp {
  const body = layout
    .replace(SPECIALS, '\\$&')
    .replace('\\{locale\\}', '(?<locale>[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{2,4})*)')
    .replace('\\{ns\\}', '(?<ns>[\\w.-]+)');

  return new RegExp(`^${body}$`);
}

type Layout = { library: Library; pattern: string };

function inlangLayouts(settings: string | null): Layout[] {
  if (!settings) {
    return [];
  }
  try {
    const found = JSON.parse(settings)?.[INLANG_PATTERN_KEY]?.pathPattern;
    const patterns: string[] = Array.isArray(found) ? found : typeof found === 'string' ? [found] : [];

    return patterns.map((pattern) => ({ library: Library.Paraglide, pattern: pattern.replace(/^\.\//, '') })).filter((layout) => layout.pattern.includes(LOCALE_TOKEN));
  } catch {
    return [];
  }
}

const layoutsOf = (rule: Rule): Layout[] => rule.layouts.map((pattern) => ({ library: rule.library, pattern }));

export async function messageFiles(files: ProjectFiles): Promise<MessageFile[]> {
  const [paths, settings] = await Promise.all([files.paths(), files.read(INLANG_SETTINGS)]);
  const layouts = [...RULES.flatMap(layoutsOf), ...inlangLayouts(settings)];
  const found = new Map<string, MessageFile>();
  for (const { library, pattern } of layouts) {
    const matcher = matcherOf(pattern);
    for (const path of paths) {
      const hit = matcher.exec(path);
      if (hit?.groups && !found.has(`${library}|${path}`)) {
        found.set(`${library}|${path}`, { path, library, locale: hit.groups.locale.replace('_', '-'), namespace: pattern.includes(NAMESPACE_TOKEN) ? (hit.groups.ns ?? null) : null });
      }
    }
  }

  return [...found.values()];
}

export const localesOf = (found: MessageFile[]): string[] => [...new Set(found.map((file) => file.locale))].sort();
