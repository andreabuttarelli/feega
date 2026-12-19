import { describe, expect, it } from 'vitest';
import { AiFailure, AiRequestError, HANDLING, failureOf, Retry } from './errors';

const LIMIT_SOURCE = 'openrouter_key_limit';

describe('failureOf', () => {
  it('maps a 403 from the key limit to out of credits', () => {
    expect(failureOf({ status: 403, limitSource: LIMIT_SOURCE })).toBe(AiFailure.OutOfCredits);
  });

  it('does not call any other 403 out of credits', () => {
    expect(failureOf({ status: 403 })).toBe(AiFailure.Unknown);
  });

  it('maps 402 to no funds', () => {
    expect(failureOf({ status: 402 })).toBe(AiFailure.NoFunds);
  });

  it.each([500, 502, 503, 504, 429])('maps %i to provider down', (status) => {
    expect(failureOf({ status })).toBe(AiFailure.ProviderDown);
  });

  it('maps 401 to an invalid key', () => {
    expect(failureOf({ status: 401 })).toBe(AiFailure.KeyInvalid);
  });

  it('maps an unrecognized model to model unavailable', () => {
    expect(failureOf({ status: 400, code: 'unrecognized_model' })).toBe(AiFailure.ModelUnavailable);
  });

  it('maps anything else to unknown', () => {
    expect(failureOf({ status: 418 })).toBe(AiFailure.Unknown);
  });
});

describe('handling', () => {
  it('never retries out of credits and offers a top up', () => {
    expect(HANDLING[AiFailure.OutOfCredits].retry).toBe(Retry.Never);
    expect(HANDLING[AiFailure.OutOfCredits].offerTopUp).toBe(true);
  });

  it('alerts us on no funds and shows the user a generic message', () => {
    expect(HANDLING[AiFailure.NoFunds].alertUs).toBe(true);
    expect(HANDLING[AiFailure.NoFunds].message).not.toMatch(/funds|balance|openrouter/i);
  });

  it('retries a provider outage once', () => {
    expect(HANDLING[AiFailure.ProviderDown].retry).toBe(Retry.Once);
  });

  it('has an entry for every failure', () => {
    for (const failure of Object.values(AiFailure)) {
      expect(HANDLING[failure], failure).toBeDefined();
    }
  });
});

describe('AiRequestError', () => {
  it('carries the failure and the user message', () => {
    const error = new AiRequestError(AiFailure.NoFunds);

    expect(error.failure).toBe(AiFailure.NoFunds);
    expect(error.message).toBe(HANDLING[AiFailure.NoFunds].message);
  });
});
