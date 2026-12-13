import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { createHandler } from '$lib/site/tools/slop/handle';
import { createLoad } from '$lib/site/tools/slop/load';
import { createNodeFetcher, nodeResolve } from '$lib/site/tools/slop/node-io';
import { createRateLimiter } from '$lib/site/tools/slop/rate-limit';

const CHECKS_PER_WINDOW = 10;
const WINDOW_MS = 10 * 60 * 1000;

const allowPrivate = dev && env.SLOP_ALLOW_PRIVATE === '1';

export const loadReport = createLoad(
  createHandler({
    fetcher: createNodeFetcher({ allowPrivate }),
    resolve: nodeResolve,
    limiter: createRateLimiter({ limit: CHECKS_PER_WINDOW, windowMs: WINDOW_MS }),
    guard: { allowPrivate }
  })
);
