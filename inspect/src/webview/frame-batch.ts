type Batch<S, E> = { read: () => S; step: (current: S, event: E) => S; commit: (next: S) => void; schedule: (run: () => void) => void };

type Pusher<E> = ((event: E) => void) & { flush: () => boolean };

export function frameBatch<S, E>({ read, step, commit, schedule }: Batch<S, E>): Pusher<E> {
  let pending: { value: S; done: boolean } | null = null;
  const finish = (batch: { value: S; done: boolean }) => {
    if (batch.done) {
      return;
    }
    batch.done = true;
    pending = null;
    commit(batch.value);
  };

  const push = (event: E) => {
    if (pending) {
      pending.value = step(pending.value, event);

      return;
    }
    const batch = { value: step(read(), event), done: false };
    pending = batch;
    schedule(() => finish(batch));
  };

  return Object.assign(push, {
    flush: () => {
      if (!pending) {
        return false;
      }
      finish(pending);

      return true;
    }
  });
}
