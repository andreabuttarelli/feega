import { tokenName } from './safe';
import type { Value } from './tree';

export type ProjectToken = { name: string; value: string };

const MIN_REF_LENGTH = 3;

const squeezed = (text: string) => text.toLowerCase().replace(/\s+/g, '');

const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

export function resolveValue({ literal, ref }: Value, tokens: ProjectToken[]): string {
  const valid = tokens.filter((token) => tokenName(token.name));
  const wanted = ref ? letters(ref) : '';
  const named = wanted.length >= MIN_REF_LENGTH ? valid.find((token) => letters(token.name).endsWith(wanted)) : undefined;
  const equal = valid.find((token) => squeezed(token.value) === squeezed(literal));
  const found = named ?? equal;

  return found ? `var(${found.name})` : literal;
}
