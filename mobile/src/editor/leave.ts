export const LEAVE_ANSWER_MS = 1500;

export enum Page {
  Ready = 'ready',
  Other = 'other'
}

type Deps = { ask(): void; leave(): void; after(ms: number, run: () => void): () => void };

export function leaving({ ask, leave, after }: Deps) {
  let cancel: (() => void) | null = null;

  const stop = (): void => {
    cancel?.();
    cancel = null;
  };

  return {
    press(page: Page): void {
      if (page !== Page.Ready) {
        leave();

        return;
      }

      stop();
      ask();
      cancel = after(LEAVE_ANSWER_MS, () => {
        cancel = null;
        leave();
      });
    },
    asked: stop,
    left(): void {
      stop();
      leave();
    }
  };
}
