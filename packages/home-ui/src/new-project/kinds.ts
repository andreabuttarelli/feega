import { AUTOMATIC, Framework, RequestKind, type FrameworkChoice } from './model';

const KIND_RULES: [RegExp, RequestKind][] = [
  [/shop|store|e-?commerce|marketplace|sell/i, RequestKind.Shop],
  [/blog|docs|magazine|journal|newsletter/i, RequestKind.Blog],
  [/dashboard|admin|analytics|tracker|crm|report/i, RequestKind.Dashboard],
  [/\bapp\b|tool|planner|manager/i, RequestKind.App]
];

const FRAMEWORK_BY_KIND: Record<RequestKind, Framework> = {
  [RequestKind.Site]: Framework.Next,
  [RequestKind.Shop]: Framework.Next,
  [RequestKind.Blog]: Framework.Astro,
  [RequestKind.Dashboard]: Framework.ReactVite,
  [RequestKind.App]: Framework.ReactVite
};

const NAMED_FRAMEWORKS: [RegExp, Framework][] = [
  [/\bsvelte(kit)?\b/i, Framework.SvelteKit],
  [/\bnuxt\b/i, Framework.Nuxt],
  [/\bvue\b/i, Framework.Vue],
  [/\bastro\b/i, Framework.Astro],
  [/\bnext(\.?js)?\b/i, Framework.Next],
  [/\breact\b|\bvite\b/i, Framework.ReactVite]
];

export const requestKindOf = (text: string) => KIND_RULES.find(([pattern]) => pattern.test(text))?.[1] ?? RequestKind.Site;

export const frameworkFor = (text: string) => NAMED_FRAMEWORKS.find(([pattern]) => pattern.test(text))?.[1] ?? FRAMEWORK_BY_KIND[requestKindOf(text)];

export const resolveFramework = (text: string, choice: FrameworkChoice) => (choice === AUTOMATIC ? frameworkFor(text) : choice);
