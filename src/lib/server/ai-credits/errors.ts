export enum AiFailure {
  OutOfCredits = 'out_of_credits',
  NoFunds = 'no_funds',
  ProviderDown = 'provider_down',
  ModelUnavailable = 'model_unavailable',
  KeyInvalid = 'key_invalid',
  Unknown = 'unknown'
}

export enum Retry {
  Never = 'never',
  Once = 'once'
}

export type RawFailure = { status: number; limitSource?: string; code?: string };

type Rule = { failure: AiFailure; matches: (raw: RawFailure) => boolean };

const KEY_LIMIT_SOURCE = 'openrouter_key_limit';
const UNRECOGNIZED_MODEL = 'unrecognized_model';
const PROVIDER_DOWN_STATUSES: readonly number[] = [429, 500, 502, 503, 504];

const RULES: readonly Rule[] = [
  { failure: AiFailure.OutOfCredits, matches: (raw) => raw.status === 403 && raw.limitSource === KEY_LIMIT_SOURCE },
  { failure: AiFailure.NoFunds, matches: (raw) => raw.status === 402 },
  { failure: AiFailure.KeyInvalid, matches: (raw) => raw.status === 401 },
  { failure: AiFailure.ModelUnavailable, matches: (raw) => raw.code === UNRECOGNIZED_MODEL },
  { failure: AiFailure.ProviderDown, matches: (raw) => PROVIDER_DOWN_STATUSES.includes(raw.status) }
];

export function failureOf(raw: RawFailure): AiFailure {
  return RULES.find((rule) => rule.matches(raw))?.failure ?? AiFailure.Unknown;
}

export type Handling = { retry: Retry; message: string; alertUs: boolean; offerTopUp: boolean };

export const HANDLING: Record<AiFailure, Handling> = {
  [AiFailure.OutOfCredits]: { retry: Retry.Never, message: 'Credits used up', alertUs: false, offerTopUp: true },
  [AiFailure.NoFunds]: { retry: Retry.Never, message: 'AI is temporarily unavailable', alertUs: true, offerTopUp: false },
  [AiFailure.ProviderDown]: { retry: Retry.Once, message: 'The model provider is down. Try another model', alertUs: false, offerTopUp: false },
  [AiFailure.ModelUnavailable]: { retry: Retry.Never, message: 'This model is no longer available', alertUs: false, offerTopUp: false },
  [AiFailure.KeyInvalid]: { retry: Retry.Never, message: 'Sign in again to use AI credits', alertUs: false, offerTopUp: false },
  [AiFailure.Unknown]: { retry: Retry.Never, message: 'Something went wrong', alertUs: false, offerTopUp: false }
};

export class AiRequestError extends Error {
  constructor(readonly failure: AiFailure) {
    super(HANDLING[failure].message);
  }
}
