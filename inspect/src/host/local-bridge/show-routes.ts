import { randomUUID } from 'node:crypto';
import { requestOf, ShowAction, type Seeing, type ShowRequest, type ShowStep, type StepResult, type Who } from '../../agents/show-steps';

export type ShowState = {
  who: (chat: string | null) => Promise<Who>;
  show: (request: ShowRequest) => Promise<StepResult[] | null>;
  seeing: () => Seeing | null;
  present?: (steps: ShowStep[]) => Promise<StepResult[]>;
};

const NO_STEPS = 'Give at least one step: open, focus, side, element, device, theme, language, play, stop, panel, chat, place, separate, present, close or now.';
const NOT_HERE = 'This editor does not take view moves: only the chat layout does. Describe it in words instead.';
const NO_ANSWER = 'Sent to the editor, which did not say what it did. Do not tell the user it was shown.';

export const showRoutes = (state: ShowState): Record<string, (query: URLSearchParams) => Promise<unknown>> => ({
  '/show': async (query) => {
    const seeing = state.seeing();
    if (!seeing) {
      return { ok: false, error: NOT_HERE };
    }
    const request = requestOf(query, randomUUID(), await state.who(query.get('chat')));
    if (request.steps.length === 0) {
      return { ok: false, error: NO_STEPS };
    }
    if (request.steps.every((step) => step.action === ShowAction.Now)) {
      return { ok: true, seeing };
    }
    const stills = request.steps.filter((step) => step.action === ShowAction.Present);
    const drawn = stills.length > 0 && state.present ? await state.present(stills) : [];
    const moves = request.steps.filter((step) => step.action !== ShowAction.Present);
    if (moves.length === 0) {
      return { ok: true, results: drawn, seeing: state.seeing() };
    }
    const results = await state.show({ ...request, steps: moves });

    return results ? { ok: true, results: [...drawn, ...results], seeing: state.seeing() } : { ok: true, results: drawn, note: NO_ANSWER };
  }
});
