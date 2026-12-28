import { cleanNeverText, NeverWhere, type NeverEntry } from '../../never-again/never-again';

export type NeverState = {
  add: (ask: { text: string; where: NeverWhere }) => Promise<NeverEntry | null>;
};

const BAD_CALL = 'Saving a never-suggest rule needs non-empty text.';

type Body = { text?: unknown };

export const neverRoutes = (state: NeverState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/never-again/add': async (_query, raw) => {
    const body = (raw ?? {}) as Body;
    const text = typeof body.text === 'string' ? cleanNeverText(body.text) : null;
    if (text === null) {
      return { ok: false, error: BAD_CALL };
    }

    const entry = await state.add({ text, where: NeverWhere.Chat });

    return entry ? { ok: true, entry } : { ok: false, error: BAD_CALL };
  }
});
