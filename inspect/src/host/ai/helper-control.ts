export enum HelperVerb {
  Stop = 'stop',
  Continue = 'continue',
  Result = 'result'
}

export type HelperAction = { from: string; helper: string; verb: HelperVerb; task?: string; page?: number };

export type HelperDone = { ok: true; chat: string; state?: string; text?: string; page?: number; pages?: number } | { ok: false; error: string };

export const RESULT_PAGE_CHARS = 8000;

export const NOT_YOURS = 'That is not one of your helpers.';

export function pageOf(text: string, page: number): { text: string; page: number; pages: number } | null {
  const pages = Math.max(1, Math.ceil(text.length / RESULT_PAGE_CHARS));
  if (!Number.isInteger(page) || page < 1 || page > pages) {
    return null;
  }

  return { text: text.slice((page - 1) * RESULT_PAGE_CHARS, page * RESULT_PAGE_CHARS), page, pages };
}

export const descendantsOf = <T extends { id: string; parent?: string | null }>(all: T[], id: string): T[] => all.filter((each) => each.parent === id).flatMap((each) => [each, ...descendantsOf(all, each.id)]);

export type Mention = { provider: string; model: string | undefined; rest: string };

const MENTION = /^@([\w-]+)(?::(\S+))?\s+([\s\S]+)$/;

export function mentionOf(text: string, providers: string[]): Mention | null {
  const found = MENTION.exec(text.trim());
  if (!found || !providers.includes(found[1])) {
    return null;
  }

  return { provider: found[1], model: found[2], rest: found[3] };
}

export const mentionHint = ({ provider, model }: Mention): string => `For this message only, the user wants the work done by a helper started with feega_delegate on provider "${provider}"${model ? `, model "${model}"` : ''}.`;
