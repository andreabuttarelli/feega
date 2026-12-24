import { requestOf, ShowAction, type Seeing, type ShowRequest } from '../../agents/show-steps';

export type ShowState = { show: (request: ShowRequest) => void; seeing: () => Seeing | null };

const NO_STEPS = 'Give at least one step: open, focus, side, element, device, theme, language, play, stop, panel, close or now.';
const NOT_OPEN = 'The Feega editor has not reported what it shows yet. Try again in a moment.';

export const showRoutes = (state: ShowState): Record<string, (query: URLSearchParams) => Promise<unknown>> => ({
  '/show': async (query) => {
    const request = requestOf(query);
    if (request.steps.length === 0) {
      return { ok: false, error: NO_STEPS };
    }
    const asksNow = request.steps.every((step) => step.action === ShowAction.Now);
    if (asksNow) {
      const seeing = state.seeing();

      return seeing ? { ok: true, seeing } : { ok: false, error: NOT_OPEN };
    }
    state.show(request);

    return { ok: true, seeing: state.seeing() };
  }
});
