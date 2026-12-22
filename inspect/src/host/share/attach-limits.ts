import { DEFAULT_LIMITS, type LogLimits } from '../../../../packages/share-protocol/src/attach';

export const ATTACH_LOG_BYTES_ENV = 'FEEGA_ATTACH_LOG_BYTES';
export const ATTACH_LOG_MS_ENV = 'FEEGA_ATTACH_LOG_MS';

const lowered = (raw: string | undefined, ceiling: number): number => {
  const value = Number(raw);

  return Number.isInteger(value) && value > 0 && value < ceiling ? value : ceiling;
};

export const attachLimitsOf = (env: NodeJS.ProcessEnv): LogLimits => ({
  windowMs: lowered(env[ATTACH_LOG_MS_ENV], DEFAULT_LIMITS.windowMs),
  maxBytes: lowered(env[ATTACH_LOG_BYTES_ENV], DEFAULT_LIMITS.maxBytes)
});
