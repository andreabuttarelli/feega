import { describe, expect, it, vi } from 'vitest';
import { delegateRoutes } from './delegate-routes';
import { HelperVerb } from '../ai/helper-control';

const route = (helper = vi.fn(async () => ({ ok: true as const, chat: 'h' }))) => ({ helper, call: delegateRoutes({ start: vi.fn(), choices: vi.fn(), helper })['/delegate'] });

describe('the delegate route with a helper id', () => {
  it('acts on the helper instead of starting a new one', async () => {
    const { helper, call } = route();

    await call(new URLSearchParams(), { chat: 'p', helper: 'h', action: 'result', page: 2 });

    expect(helper).toHaveBeenCalledWith({ from: 'p', helper: 'h', verb: HelperVerb.Result, task: undefined, page: 2 });
  });

  it('names the valid actions when the action is wrong', async () => {
    const { call } = route();

    expect(await call(new URLSearchParams(), { chat: 'p', helper: 'h', action: 'kill' })).toEqual({ ok: false, error: 'action is one of: stop, continue, result.' });
  });
});
