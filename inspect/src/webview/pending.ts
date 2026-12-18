export const SPINNER_DELAY_MS = 150;

type Handler = (event: Event) => unknown;

type ErrorSink = (text: string) => void;

const messageOf = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

let errorSink: ErrorSink = () => {};

export const setPendingErrorSink = (sink: ErrorSink) => (errorSink = sink);

export const reportFailure = (reason: unknown) => errorSink(messageOf(reason));

const isPromise = (value: unknown): value is PromiseLike<unknown> => typeof (value as PromiseLike<unknown> | null)?.then === 'function';

const isField = (node: HTMLElement) => node instanceof HTMLInputElement || node instanceof HTMLSelectElement || node instanceof HTMLTextAreaElement;

export function pending(node: HTMLElement, initial: Handler | undefined) {
  const trigger = isField(node) ? 'change' : 'click';
  let handler = initial;
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const begin = () => {
    busy = true;
    node.setAttribute('aria-busy', 'true');
    node.setAttribute('aria-disabled', 'true');
    node.inert = isField(node);
    timer = setTimeout(() => node.setAttribute('data-spinning', ''), SPINNER_DELAY_MS);
  };

  const end = () => {
    busy = false;
    clearTimeout(timer);
    node.removeAttribute('aria-busy');
    node.removeAttribute('data-spinning');
    node.removeAttribute('aria-disabled');
    node.inert = false;
  };

  const fail = (reason: unknown) => {
    end();
    reportFailure(reason);
  };

  const onclick = (event: Event) => {
    if (busy) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }

    const result = handler?.(event);
    if (!isPromise(result)) {
      return;
    }

    begin();
    result.then(end, fail);
  };

  node.addEventListener(trigger, onclick);

  return {
    update(next: Handler | undefined) {
      handler = next;
    },
    destroy() {
      clearTimeout(timer);
      node.removeEventListener(trigger, onclick);
    }
  };
}
