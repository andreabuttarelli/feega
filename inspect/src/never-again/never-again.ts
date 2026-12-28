export enum NeverWhere {
  Chat = 'chat',
  Card = 'card',
  Phone = 'phone'
}

export type NeverEntry = {
  id: string;
  text: string;
  at: number;
  where: NeverWhere;
};

export const NEVER_AGAIN_MAX_CHARS = 500;

const PROMPT_HEAD = 'Never suggest, propose, or offer any of the following (the user asked never to see these again):';

export const isNeverWhere = (value: unknown): value is NeverWhere => Object.values(NeverWhere).includes(value as NeverWhere);

export function cleanNeverText(raw: string): string | null {
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (!collapsed) {
    return null;
  }

  return collapsed.slice(0, NEVER_AGAIN_MAX_CHARS);
}

export const sameNeverText = (a: string, b: string): boolean => (cleanNeverText(a) ?? '').toLowerCase() === (cleanNeverText(b) ?? '').toLowerCase();

export function neverAgainPrompt(entries: NeverEntry[]): string | null {
  if (entries.length === 0) {
    return null;
  }

  return [PROMPT_HEAD, ...entries.map((entry) => `- ${entry.text}`)].join('\n');
}
