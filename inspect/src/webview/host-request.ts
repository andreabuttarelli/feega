import type { HostMessage, ToView, ViewMessage } from '../messages';

export const REQUEST_TIMEOUT_MS = 30_000;

type Options = { done?: (reply: ViewMessage) => boolean; failure?: (reply: ViewMessage) => string | null };

type Waiter = { replies: readonly ToView[]; settle: (reply: ViewMessage) => void };

export function requester({ send }: { send: (message: HostMessage) => void }) {
  const waiters = new Set<Waiter>();

  return {
    request(message: HostMessage, replies: readonly ToView[], { done = () => true, failure = () => null }: Options = {}) {
      return new Promise<ViewMessage>((resolve, reject) => {
        const waiter: Waiter = {
          replies,
          settle: (reply) => {
            if (!done(reply)) {
              return;
            }

            finish();
            const reason = failure(reply);
            reason === null ? resolve(reply) : reject(new Error(reason));
          }
        };
        const timer = setTimeout(() => {
          finish();
          reject(new Error('Feega did not answer in time'));
        }, REQUEST_TIMEOUT_MS);
        const finish = () => {
          clearTimeout(timer);
          waiters.delete(waiter);
        };

        waiters.add(waiter);
        send(message);
      });
    },
    heard(reply: ViewMessage) {
      [...waiters].filter((waiter) => waiter.replies.includes(reply.kind as ToView)).forEach((waiter) => waiter.settle(reply));
    }
  };
}

export type Ask = ReturnType<typeof requester>['request'];
