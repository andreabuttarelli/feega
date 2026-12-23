import type { RateLimits } from './ledger';

export const SWITCH_VAR = 'FEEGA_AI_ENABLED';

export const KEY_VAR = 'FEEGA_AI_UPSTREAM_KEY';

export const LIMITS: RateLimits = { orgMinute: 240, orgDay: 10_000, userMinute: 90, userDay: 4_000 };

export const MAX_OUTPUT_TOKENS = 64_000;

export const MAX_INPUT_TOKENS = 1_000_000;

export const CHARS_PER_INPUT_TOKEN = 2.5;

export const STALE_HOLD_MINUTES = 30;

const ON_VALUES = ['1', 'true', 'on'];

type Env = Record<string, string | undefined>;

const GATEWAY_AUTH_VARS = [KEY_VAR, 'AI_GATEWAY_API_KEY', 'VERCEL_OIDC_TOKEN', 'VERCEL'];

export const aiOffered = (env: Env): boolean => ON_VALUES.includes((env[SWITCH_VAR] ?? '').toLowerCase()) && GATEWAY_AUTH_VARS.some((name) => Boolean(env[name]));

const MODELS_VAR = 'FEEGA_AI_MODELS';
const ALL_MAKERS = 'all';

export const modelsOffered = (env: Env): boolean => aiOffered(env) && env[MODELS_VAR] === ALL_MAKERS;
