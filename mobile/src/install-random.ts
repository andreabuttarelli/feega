type Source = <T extends ArrayBufferView>(array: T) => T;

type Target = { crypto?: { getRandomValues?: Source } };

const NO_SOURCE = 'No secure random source on this device. Pairing keys cannot be made.';

export function installRandom(target: Target, fallback: Source | undefined): void {
  if (typeof target.crypto?.getRandomValues === 'function') {
    return;
  }

  if (typeof fallback !== 'function') {
    throw new Error(NO_SOURCE);
  }

  Object.defineProperty(target, 'crypto', { value: { ...(target.crypto ?? {}), getRandomValues: fallback }, configurable: true, writable: true });
}
