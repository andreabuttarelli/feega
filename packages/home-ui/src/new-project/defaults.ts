import { Framework, type Options } from './model';

const DASHBOARD_WORDS = /dashboard|admin|analytics|tracker|crm|\bapp\b/i;
const CONTENT_WORDS = /blog|docs|portfolio|magazine|journal/i;
const LEADING_FILLER = /^(a|an|the|my|build|make|create|me|for)\s+/i;
const NAME_WORDS = 4;
const SLUG_MAX = 40;
const FALLBACK_NAME = 'new-project';

const frameworkOf = (request: string) => {
  if (DASHBOARD_WORDS.test(request)) {
    return Framework.ReactVite;
  }
  if (CONTENT_WORDS.test(request)) {
    return Framework.Astro;
  }

  return Framework.Next;
};

const PROPER_NAME = /\s([A-Z][\p{L}\p{N}]{2,})/u;

export const nameOf = (request: string) => {
  const proper = PROPER_NAME.exec(request.trim())?.[1];
  if (proper) {
    return proper.toLowerCase();
  }
  let words = request.trim().replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim();
  while (LEADING_FILLER.test(words)) {
    words = words.replace(LEADING_FILLER, '');
  }

  return words.split(/\s+/).filter(Boolean).slice(0, NAME_WORDS).join('-').toLowerCase().slice(0, SLUG_MAX);
};

export const defaultsFor = (request: string, documents: string): Options => ({ framework: frameworkOf(request), folder: documents, name: nameOf(request) || FALLBACK_NAME });

export const FRAMEWORK_LABEL: Record<Framework, string> = { [Framework.Next]: 'Next.js', [Framework.ReactVite]: 'React', [Framework.Astro]: 'Astro' };

export const followRequest = (current: Options, from: string, to: string, documents: string): Options => {
  const before = defaultsFor(from, documents);
  const after = defaultsFor(to, documents);

  return { ...current, framework: current.framework === before.framework ? after.framework : current.framework, name: current.name === before.name ? after.name : current.name };
};
