import { AUTOMATIC, Framework, type Options } from './model';

const LEADING_FILLER = /^(a|an|the|my|build|make|create|me|for)\s+/i;
const NAME_WORDS = 4;
const SLUG_MAX = 40;
const FALLBACK_NAME = 'new-project';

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

const slugOf = (text: string) => text.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, SLUG_MAX);

export const projectName = (options: Options, request: string, brand: string) => {
  const typed = options.name !== (nameOf(request) || FALLBACK_NAME);

  return typed ? options.name : slugOf(brand) || options.name;
};

export const defaultsFor = (request: string, documents: string): Options => ({ framework: AUTOMATIC, folder: documents, name: nameOf(request) || FALLBACK_NAME });

export const FRAMEWORK_LABEL: Record<Framework, string> = { [Framework.ReactVite]: 'React with Vite', [Framework.Next]: 'Next.js', [Framework.SvelteKit]: 'SvelteKit', [Framework.Vue]: 'Vue', [Framework.Astro]: 'Astro', [Framework.Nuxt]: 'Nuxt' };

export const followRequest = (current: Options, from: string, to: string, documents: string): Options => {
  const before = defaultsFor(from, documents);
  const after = defaultsFor(to, documents);

  return { ...current, name: current.name === before.name ? after.name : current.name };
};
