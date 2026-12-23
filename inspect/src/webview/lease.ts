import { leaseKeeper } from '../lease/keeper';
import { bindLeaseSignals } from './lease-signals';

export const WEBVIEW_TICK_MS = 5_000;

type Every = (run: () => void, ms: number) => () => void;

const intervalEvery: Every = (run, ms) => {
  const timer = setInterval(run, ms);

  return () => clearInterval(timer);
};

export function startLease(target: EventTarget, post: () => void, every: Every = intervalEvery): () => void {
  const keeper = leaseKeeper({ now: Date.now, report: post });
  const unbind = bindLeaseSignals(target, keeper);
  const stopTimer = every(keeper.tick, WEBVIEW_TICK_MS);

  return () => {
    unbind();
    stopTimer();
  };
}
