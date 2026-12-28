type Listener = () => void;

const listeners = new Set<Listener>();
let waiting = false;

export const askFocus = (): void => {
  waiting = true;
  listeners.forEach((listener) => listener());
};

export const takeFocus = (): boolean => {
  const was = waiting;
  waiting = false;

  return was;
};

export const onAskFocus = (listener: Listener): (() => void) => {
  listeners.add(listener);

  return () => void listeners.delete(listener);
};
