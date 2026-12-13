import { runCheck, type Report } from './check';
import type { Fetcher } from './fetch';
import { CheckError, type GuardOptions, type Refusal, type Resolver } from './guard';
import { Outcome } from './outcome';
import type { RateLimiter } from './rate-limit';

export { Outcome };

export type Result =
  | { readonly outcome: Outcome.Idle }
  | { readonly outcome: Outcome.Report; readonly report: Report }
  | { readonly outcome: Outcome.Refused; readonly refusal: Refusal; readonly message: string }
  | { readonly outcome: Outcome.Limited; readonly retryAfterSec: number };

export type HandlerDeps = { readonly fetcher: Fetcher; readonly resolve: Resolver; readonly limiter: RateLimiter; readonly guard?: GuardOptions };

export type Request = { readonly target: string | null; readonly ip: string };

export function createHandler(deps: HandlerDeps): (request: Request) => Promise<Result> {
  return async ({ target, ip }) => {
    if (!target?.trim()) {
      return { outcome: Outcome.Idle };
    }

    const turn = deps.limiter.take(ip);
    if (!turn.allowed) {
      return { outcome: Outcome.Limited, retryAfterSec: turn.retryAfterSec };
    }

    try {
      return { outcome: Outcome.Report, report: await runCheck(target, deps) };
    } catch (error) {
      if (error instanceof CheckError) {
        return { outcome: Outcome.Refused, refusal: error.refusal, message: error.message };
      }

      throw error;
    }
  };
}
