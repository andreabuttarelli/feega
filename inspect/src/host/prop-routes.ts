import type { ControlsReply, SetAsk, SetReply } from './prop-set';

type Route = (query: URLSearchParams, body: unknown) => Promise<unknown>;

export type PropsBridge = { controls: (file: string) => Promise<ControlsReply>; set: (ask: SetAsk) => Promise<SetReply> };

const BAD_ASK: SetReply = { ok: false, errors: ['Send component (the file of the component), usage (file:line:col of the instance), and set and/or remove.'] };

const textOf = (given: unknown): string | null => (typeof given === 'string' && given !== '' ? given : null);

const listOf = (given: unknown): string[] | undefined => (Array.isArray(given) && given.every((item) => typeof item === 'string') ? given : undefined);

function askOf(body: unknown): SetAsk | null {
  const given = (body ?? {}) as Record<string, unknown>;
  const component = textOf(given.component);
  const usage = textOf(given.usage);
  const set = typeof given.set === 'object' && given.set !== null && !Array.isArray(given.set) ? (given.set as Record<string, unknown>) : undefined;

  return component && usage ? { component, usage, set, remove: listOf(given.remove) } : null;
}

export const propRoutes = (bridge: PropsBridge): Record<string, Route> => ({
  '/props/controls': async (query) => bridge.controls(query.get('component') ?? ''),
  '/props/set': async (_query, body) => {
    const ask = askOf(body);

    return ask ? bridge.set(ask) : BAD_ASK;
  }
});
