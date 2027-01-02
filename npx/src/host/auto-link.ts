import { LinkedBy, type AutoPhonePort } from './phone-port';
import type { LinkLease } from './link-lease';

export type AutoLinkDeps = {
  port: AutoPhonePort;
  lease: LinkLease;
  account: () => Promise<string | null>;
  enabled: () => boolean;
  now: () => number;
};

export const RETRY_AFTER_MS = 30_000;

export function autoLink({ port, lease, account, enabled, now }: AutoLinkDeps): () => Promise<void> {
  let seen: string | null | undefined;
  let failedAt: number | null = null;

  return async () => {
    const user = await account();
    if (seen !== undefined && user !== seen) {
      port.close();
      failedAt = null;
    }
    seen = user;
    lease.renew();

    if (!user) {
      port.close();
      lease.release();

      return;
    }

    if (!lease.holds()) {
      port.unlink();
    }

    if (!enabled()) {
      port.unlink(LinkedBy.Itself);
      port.linked() || lease.release();
      await port.watch();

      return;
    }

    if (!lease.tryClaim()) {
      await port.watch();

      return;
    }

    if (failedAt !== null && now() - failedAt < RETRY_AFTER_MS) {
      return;
    }

    failedAt = (await port.join().catch(() => false)) ? null : now();
  };
}

export function closeLink(stop: () => void, port: Pick<AutoPhonePort, 'close'>, lease: Pick<LinkLease, 'release'>): void {
  stop();
  port.close();
  lease.release();
}

export function keepStepping(step: () => Promise<void>, subscribe: (changed: () => void) => () => void, everyMs: number): () => void {
  let running = false;
  let again = false;

  const run = async (): Promise<void> => {
    if (running) {
      again = true;

      return;
    }

    running = true;
    await step().catch(() => undefined);
    running = false;
    if (again) {
      again = false;
      await run();
    }
  };

  const timer = setInterval(() => void run(), everyMs);
  timer.unref();
  const unsubscribe = subscribe(() => void run());
  void run();

  return () => {
    clearInterval(timer);
    unsubscribe();
  };
}
