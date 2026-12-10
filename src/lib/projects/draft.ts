import { Stack } from '../../../cli/lib/scaffold/stacks';
import { Template } from '../../../cli/lib/scaffold/templates';

export type Draft = { stack: Stack; template: Template; name: string };

export const MAX_DRAFT_NAME = 60;

const DRAFT_INPUT = 'draft:';

const oneOf = <T extends string>(values: T[], value: string | null): T | null => values.find((candidate) => candidate === value) ?? null;

export function draftOfParams(params: URLSearchParams): Draft | null {
  const stack = oneOf(Object.values(Stack), params.get('stack'));
  const template = oneOf(Object.values(Template), params.get('template'));
  const name = (params.get('name') ?? '').trim();

  return stack && template && name && name.length <= MAX_DRAFT_NAME ? { stack, template, name } : null;
}

export const draftInputOf = (draft: Draft): string => `${DRAFT_INPUT}${new URLSearchParams(draft)}`;

export const draftOfInput = (input: string): Draft | null => (input.startsWith(DRAFT_INPUT) ? draftOfParams(new URLSearchParams(input.slice(DRAFT_INPUT.length))) : null);

export const STACK_FRAMEWORK: Record<Stack, string> = {
  [Stack.ReactVite]: 'react',
  [Stack.Next]: 'next',
  [Stack.SvelteKit]: 'sveltekit',
  [Stack.VueVite]: 'vue',
  [Stack.Astro]: 'astro',
  [Stack.Nuxt]: 'nuxt'
};

export const STACK_ORDER: Stack[] = [Stack.Next, Stack.Nuxt, Stack.SvelteKit, Stack.Astro, Stack.ReactVite, Stack.VueVite];
