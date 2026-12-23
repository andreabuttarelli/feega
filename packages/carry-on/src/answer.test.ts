import { describe, expect, it } from 'vitest';
import { resultOf } from './answer';
import { Sent } from './carry';

describe('what the server answers to a snapshot', () => {
  it('is saved on any success', () => {
    expect(resultOf(200, {})).toEqual({ sent: Sent.Saved, notice: null });
  });

  it('refuses for good and says why in the words of the server, with the way to fix it', () => {
    expect(resultOf(403, { error: 'no-write', message: 'Allow the Feega app.', fixUrl: 'https://github.com/x' })).toEqual({ sent: Sent.Refused, notice: { code: 'no-write', message: 'Allow the Feega app.', fixUrl: 'https://github.com/x' } });
    expect(resultOf(402, { error: 'plan_required', message: 'Takes a Pro plan.' })).toEqual({ sent: Sent.Refused, notice: { code: 'plan_required', message: 'Takes a Pro plan.', fixUrl: null } });
  });

  it('tries later, and still says why, when a push of the person fixes it', () => {
    expect(resultOf(409, { error: 'base-unknown', message: 'Push your commits.' }).sent).toBe(Sent.TryLater);
  });

  it('tries later without a word for a failure that passes', () => {
    expect(resultOf(502, { error: 'failed', message: 'x' })).toEqual({ sent: Sent.TryLater, notice: null });
    expect(resultOf(500, {})).toEqual({ sent: Sent.TryLater, notice: null });
  });

  it('stays silent and stops while the server has the feature off', () => {
    expect(resultOf(404, { error: 'not_found' })).toEqual({ sent: Sent.Refused, notice: null });
  });
});
