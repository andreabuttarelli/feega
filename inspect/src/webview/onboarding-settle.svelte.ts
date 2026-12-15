export const REPORT_SETTLE_MS = 1500;

export function settled<T>(read: () => T | null, waitMs: number): { readonly value: T | null } {
  let value = $state<T | null>(null);

  $effect(() => {
    const next = read();
    if (next === null) {
      value = null;
      return;
    }
    const timer = setTimeout(() => (value = next), waitMs);

    return () => clearTimeout(timer);
  });

  return {
    get value() {
      return value;
    }
  };
}
