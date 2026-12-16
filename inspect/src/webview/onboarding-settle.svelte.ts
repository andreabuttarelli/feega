export const REPORT_SETTLE_MS = 300;

export function settled<T>(read: () => T | null, waitMs: number): { readonly value: T | null } {
  let value = $state<T | null>(null);
  let latest: T | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  $effect(() => {
    latest = read();
    if (latest === null) {
      value = null;
      return;
    }
    if (value === null) {
      value = latest;
      return;
    }
    timer ??= setTimeout(() => {
      timer = null;
      value = latest;
    }, waitMs);
  });

  $effect(() => () => timer && clearTimeout(timer));

  return {
    get value() {
      return value;
    }
  };
}
