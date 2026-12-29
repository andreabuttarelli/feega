import type { Launch } from './agent-session';
import type { RelayLease } from './credits-relay';

const GATEWAY_ENV = { url: 'ANTHROPIC_BASE_URL', token: 'ANTHROPIC_AUTH_TOKEN' } as const;
const SOLD_MODELS = { ANTHROPIC_MODEL: 'claude-sonnet-5-6', ANTHROPIC_DEFAULT_OPUS_MODEL: 'claude-opus-5-6', ANTHROPIC_DEFAULT_SONNET_MODEL: 'claude-sonnet-5-6', ANTHROPIC_DEFAULT_HAIKU_MODEL: 'claude-haiku-5-5', ANTHROPIC_SMALL_FAST_MODEL: 'claude-haiku-5-5', CLAUDE_CODE_MAX_OUTPUT_TOKENS: '64000' } as const;

export const soldLaunch = (launch: Launch, lease: RelayLease): Launch => ({ ...launch, env: { ...launch.env, ...SOLD_MODELS, [GATEWAY_ENV.url]: lease.url, [GATEWAY_ENV.token]: lease.secret } });
