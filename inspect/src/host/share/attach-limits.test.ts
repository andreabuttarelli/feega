import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS } from '../../../../packages/share-protocol/src/attach';
import { ATTACH_LOG_BYTES_ENV, ATTACH_LOG_MS_ENV, attachLimitsOf } from './attach-limits';

describe('the limits of the event log', () => {
  it('are 10 minutes and 5 MB when nothing is set', () => {
    expect(attachLimitsOf({})).toEqual({ windowMs: 600_000, maxBytes: 5 * 1024 * 1024 });
  });

  it('can be lowered from the environment', () => {
    expect(attachLimitsOf({ [ATTACH_LOG_BYTES_ENV]: '2000', [ATTACH_LOG_MS_ENV]: '5000' })).toEqual({ windowMs: 5000, maxBytes: 2000 });
  });

  it('are never raised above the defaults, and a value that is not a positive whole number is ignored', () => {
    expect(attachLimitsOf({ [ATTACH_LOG_BYTES_ENV]: '99999999999', [ATTACH_LOG_MS_ENV]: '99999999999' })).toEqual(DEFAULT_LIMITS);
    expect(attachLimitsOf({ [ATTACH_LOG_BYTES_ENV]: '-5', [ATTACH_LOG_MS_ENV]: 'soon' })).toEqual(DEFAULT_LIMITS);
    expect(attachLimitsOf({ [ATTACH_LOG_BYTES_ENV]: '0' })).toEqual(DEFAULT_LIMITS);
  });
});
