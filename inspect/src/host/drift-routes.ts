import { DriftKind, LinkAction, type LinkAsk, type Linked } from './agent-loop/unlinked';

type Route = (query: URLSearchParams, body: unknown) => Promise<unknown>;

export type DriftBridge = { apply: (ask: LinkAsk) => Promise<Linked> };

const BAD_ASK = 'Send an action of link or except, and a kind of colour, text or scale.';

const oneOf = <T extends string>(values: Record<string, T>, given: unknown, fallback: T): T | null => (given === undefined ? fallback : (Object.values(values).find((v) => v === given) ?? null));

const textOf = (given: unknown): string | undefined => (typeof given === 'string' ? given : undefined);

const lineOf = (given: unknown): number | undefined => (typeof given === 'number' ? given : undefined);

export const driftRoutes = (host: DriftBridge): Record<string, Route> => ({
  '/design/link': async (_query, body) => {
    const given = (body ?? {}) as Record<string, unknown>;
    const kind = oneOf(DriftKind, given.kind, DriftKind.Colour);
    const action = oneOf(LinkAction, given.action, LinkAction.Link);
    if (kind === null || action === null) {
      return { error: BAD_ASK };
    }
    const out = await host.apply({ kind, action, token: textOf(given.token), file: textOf(given.file), line: lineOf(given.line) });

    return out.ok ? out : { error: out.reason };
  }
});
